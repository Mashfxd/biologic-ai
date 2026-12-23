import { isAnimalReadyForMating } from './species-config.mjs';

export async function syncAnimalCurrentWeight(tx, animalId) {
  const latestGrowth = await tx.growthLog.findFirst({
    where: {
      animal_id: animalId,
    },
    orderBy: [
      {
        date: 'desc',
      },
      {
        id: 'desc',
      },
    ],
    select: {
      weight: true,
    },
  });

  if (!latestGrowth) throw new Error('LAST_WEIGHT');

  const animal = tx.animal?.findUnique
    ? await tx.animal.findUnique({
        where: { id: animalId },
        select: {
          species: true,
          breed: true,
          gender: true,
          status: true,
          purpose: true,
          birthDate: true,
          partosComoMadre: {
            select: {
              birthDate: true,
              bornAlive: true,
              bornDead: true,
              avgBirthWeight: true,
              weaningDate: true,
            },
          },
        },
      })
    : null;

  const updateData = {
    currentWeight: latestGrowth.weight,
  };

  if (animal) {
    updateData.readyForMating = isAnimalReadyForMating(
      {
        ...animal,
        currentWeight: latestGrowth.weight,
      },
      animal.partosComoMadre || []
    );
  }

  await tx.animal.update({
    where: {
      id: animalId,
    },
    data: updateData,
  });
}
