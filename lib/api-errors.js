import { NextResponse } from 'next/server';

export function logError(route, error, meta = {}) {
  const payload = {
    level: 'error',
    timestamp: new Date().toISOString(),
    route,
    code: error?.code || null,
    message: error?.message || 'Unknown error',
    ...meta,
  };
  console.error(JSON.stringify(payload));
}

export function handleApiError(
  error,
  {
    route = 'api',
    fallbackMessage = 'Error interno del servidor',
    conflictMessage = 'Ya existe un registro con estos datos.',
    notFoundMessage = 'El registro solicitado no existe.',
    foreignKeyMessage = 'No se puede completar la operación porque existen registros relacionados.',
    serializableMessage = 'Otro usuario modificó este registro. Actualiza y vuelve a intentar.',
  } = {}
) {
  if (error instanceof SyntaxError) {
    return NextResponse.json(
      { error: 'El cuerpo de la solicitud no es un JSON válido.' },
      { status: 400 }
    );
  }

  if (error?.message === 'INVALID_DATE') {
    return NextResponse.json(
      { error: 'La fecha proporcionada no es válida.' },
      { status: 400 }
    );
  }

  if (error?.message === 'DATE_BEFORE_BIRTH') {
    return NextResponse.json(
      {
        error:
          'La fecha del registro no puede ser anterior a la fecha de nacimiento del animal.',
      },
      { status: 400 }
    );
  }

  if (error?.message === 'LAST_WEIGHT') {
    return NextResponse.json(
      {
        error:
          'El animal debe conservar al menos un pesaje. Edita el peso o registra uno de reemplazo.',
      },
      { status: 409 }
    );
  }

  if (error?.message === 'LAST_ADMIN') {
    return NextResponse.json(
      {
        error:
          'Debe permanecer al menos un administrador activo en el sistema.',
      },
      { status: 409 }
    );
  }

  if (error?.message === 'SELF_DEMOTION') {
    return NextResponse.json(
      {
        error:
          'No puedes quitar tu propio rol de administrador. Pide a otro administrador que realice el cambio.',
      },
      { status: 400 }
    );
  }

  if (error?.message === 'ANIMAL_NOT_FOUND') {
    return NextResponse.json(
      { error: 'El animal seleccionado no existe.' },
      { status: 404 }
    );
  }

  if (error?.message === 'ANIMAL_NOT_ACTIVE') {
    return NextResponse.json(
      {
        error:
          'No se puede registrar tratamiento para un animal vendido o fallecido.',
      },
      { status: 400 }
    );
  }

  if (error?.message === 'ANIMAL_HAS_HISTORY') {
    return NextResponse.json(
      {
        error:
          'No se puede eliminar físicamente este animal porque tiene historial asociado. Cambia su estado a Vendido o Fallecido para conservar la trazabilidad.',
      },
      { status: 409 }
    );
  }

  if (error?.code === 'P2034') {
    return NextResponse.json({ error: serializableMessage }, { status: 409 });
  }

  if (error?.code === 'P2002') {
    return NextResponse.json({ error: conflictMessage }, { status: 409 });
  }

  if (error?.code === 'P2025') {
    return NextResponse.json({ error: notFoundMessage }, { status: 404 });
  }

  if (error?.code === 'P2003') {
    return NextResponse.json({ error: foreignKeyMessage }, { status: 409 });
  }

  if (error?.code === 'P1001') {
    return NextResponse.json(
      { error: 'No se pudo conectar a la base de datos.' },
      { status: 503 }
    );
  }

  logError(route, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

export function rateLimitResponse(rateResult, message) {
  return NextResponse.json(
    {
      error:
        message ||
        `Demasiadas solicitudes. Intenta nuevamente en ${rateResult.retryAfterSeconds} segundos.`,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(rateResult.retryAfterSeconds),
      },
    }
  );
}
