"use client";
import React, { useState, useEffect, useRef } from 'react';
import {
  PlusCircle,
  PawPrint,
  X,
  Edit,
  Trash2,
  Heart,
  Search,
  Sparkles,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Card from '@/components/ui/Card';
import {
  CUY_MATING_MIN_AGE_DAYS,
  TARGET_MAX_BIRTHS,
  getBreedsForSpecies,
  getMinMatingWeight,
} from '@/lib/species-config.mjs';
import { formatCalendarDate, getTodayInputValue } from '@/lib/dates.mjs';
import { notifyDataChanged } from '@/lib/realtime-events';

function renderMaternalBadge(maternal) {
  if (!maternal) return null;

  if (maternal.status === 'CYCLE_COMPLETE') {
    return (
      <span className="inline-flex items-center gap-1 bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
        <AlertTriangle size={10} /> FIN CICLO · SACA
      </span>
    );
  }

  if (maternal.status === 'EARLY_CULL') {
    return (
      <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
        <AlertTriangle size={10} /> BAJO DESEMPEÑO · SACA
      </span>
    );
  }

  if (maternal.status === 'APPROACHING_END') {
    return (
      <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
        <Clock size={10} /> ÚLTIMO CICLO (4/5)
      </span>
    );
  }

  if (maternal.isElite) {
    return (
      <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
        <Sparkles size={10} /> SACA BUENAS CRÍAS
      </span>
    );
  }

  return null;
}

export default function AnimalsPage() {
  const [animals, setAnimals] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const modalTitleId = editingId ? 'editar-animal-title' : 'nuevo-animal-title';
  const firstModalFieldRef = useRef(null);

  const [formData, setFormData] = useState({
    name: '',
    species: 'Cuy',
    breed: '',
    birthDate: '',
    gender: 'HEMBRA',
    currentWeight: '',
    status: 'HEALTHY',
    purpose: 'Engorde',
    litterCode: '',
  });

  useEffect(() => {
    if (!showModal) return;

    firstModalFieldRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowModal(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModal]);

  const fetchAnimals = async () => {
    setLoading(true);

    try {
      const res = await fetch('/api/animals', { cache: 'no-store' });
      const text = await res.text();

      if (!res.ok || !text) {
        setAnimals([]);
        return;
      }

      const data = JSON.parse(text);
      setAnimals(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error al cargar animales:', error);
      setAnimals([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnimals();
  }, []);

  const handleOpenNewModal = () => {
    setEditingId(null);
    setErrorMsg('');
    setFormData({
      name: '',
      species: 'Cuy',
      breed: '',
      birthDate: '',
      gender: 'HEMBRA',
      currentWeight: '',
      status: 'HEALTHY',
      purpose: 'Engorde',
      litterCode: '',
    });
    setShowModal(true);
  };

  const handleEditClick = (animal) => {
    setEditingId(animal.id);
    setErrorMsg('');
    setFormData({
      name: animal.name,
      species: 'Cuy',
      breed: animal.breed,
      birthDate: animal.birthDate ? animal.birthDate.split('T')[0] : '',
      gender: animal.gender || 'HEMBRA',
      currentWeight: animal.currentWeight,
      status: animal.status || 'HEALTHY',
      purpose: animal.purpose || 'Engorde',
      litterCode: animal.litterCode || '',
    });
    setShowModal(true);
  };

  const handleDeleteClick = async (id, name) => {
    if (!confirm(`¿Eliminar el registro de "${name}"?`)) return;
    setErrorMsg('');

    try {
      const res = await fetch(`/api/animals?id=${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        await fetchAnimals();
        notifyDataChanged('animals');
      } else {
        setErrorMsg(data.error || 'No se pudo eliminar el animal.');
      }
    } catch {
      setErrorMsg('Error de conexión con el servidor.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    try {
      const isUpdating = editingId !== null;
      const payload = {
        ...formData,
        currentWeight: parseFloat(formData.currentWeight),
      };

      const res = await fetch('/api/animals', {
        method: isUpdating ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isUpdating ? { ...payload, id: editingId } : payload),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setShowModal(false);
        await fetchAnimals();
        notifyDataChanged('animals');
      } else {
        const details = data.details
          ? Object.values(data.details).flat().join(' ')
          : '';
        setErrorMsg(data.error || details || 'Error al guardar el animal.');
      }
    } catch {
      setErrorMsg('Error de conexión con el servidor.');
    }
  };

  const breedOptions = getBreedsForSpecies(formData.species);
  const hasCustomBreed =
    formData.breed &&
    !breedOptions.some((option) => option.value === formData.breed);

  const selectedMinWeight = getMinMatingWeight(
    formData.breed || 'Otra',
    formData.gender
  );
  const selectedMinAge = CUY_MATING_MIN_AGE_DAYS[formData.gender];

  const filteredAnimals = animals.filter((animal) => {
    const term = searchTerm.toLowerCase();
    const visualStatus =
      animal.status === 'HEALTHY'
        ? 'activo saludable sano'
        : animal.status === 'SICK'
          ? 'enfermo tratamiento'
          : animal.status === 'SOLD'
            ? 'vendido saca'
            : 'mortalidad fallecido muerto';
    const matingKeywords = animal.mating?.eligible ? 'apto empadre' : '';
    const maternalKeywords = animal.maternal?.label?.toLowerCase() || '';

    return (
      animal.name?.toLowerCase().includes(term) ||
      animal.species?.toLowerCase().includes(term) ||
      animal.breed?.toLowerCase().includes(term) ||
      animal.gender?.toLowerCase().includes(term) ||
      animal.status?.toLowerCase().includes(term) ||
      animal.purpose?.toLowerCase().includes(term) ||
      animal.litterCode?.toLowerCase().includes(term) ||
      animal.currentWeight?.toString().includes(term) ||
      animal.age?.label?.toLowerCase().includes(term) ||
      formatCalendarDate(animal.birthDate).includes(term) ||
      visualStatus.includes(term) ||
      matingKeywords.includes(term) ||
      maternalKeywords.includes(term)
    );
  });

  return (
    <div className="space-y-4 md:space-y-6">
      <Card className="p-4 md:p-6 bg-transparent border-none shadow-none md:bg-white md:border-solid md:shadow-sm dark:md:bg-slate-900 dark:border-slate-800 transition-colors">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
          <div>
            <h3 className="text-xl font-bold text-slate-800 dark:text-white">
              Inventario y Censo de Cuyes
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
              Control de edad, partos (base 5), empadre estricto por raza y selección genética
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenNewModal}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 transition-all shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
          >
            <PlusCircle size={20} aria-hidden="true" focusable="false" />
            Nuevo Cuy
          </button>
        </div>

        {errorMsg && !showModal && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-900/50 text-sm font-bold text-rose-700 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

        <div className="mb-4">
          <div className="relative w-full sm:w-[440px]">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por arete, raza, edad, fecha, apto empadre, saca..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 dark:text-slate-200 placeholder-slate-400"
            />
          </div>
        </div>

        <div className="md:border md:border-slate-100 dark:md:border-slate-800 md:rounded-xl md:overflow-x-auto bg-[#F8FAFC] dark:bg-slate-900 md:bg-white dark:md:bg-slate-950 p-2 md:p-0 rounded-xl transition-colors">
          <table className="w-full text-left border-collapse">
            <thead className="hidden md:table-header-group bg-[#F8FAFC] dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Arete / Genética
                </th>
                <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Nacimiento / Edad
                </th>
                <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Peso / Empadre
                </th>
                <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Partos / Selección
                </th>
                <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Estado
                </th>
                <th className="px-5 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="flex flex-col md:table-row-group gap-4 md:gap-0">
              {filteredAnimals.length > 0 ? (
                filteredAnimals.map((animal) => {
                  const apto = Boolean(animal.mating?.eligible);
                  const maternal = animal.maternal;
                  const isCullAlert =
                    maternal?.status === 'CYCLE_COMPLETE' ||
                    maternal?.status === 'EARLY_CULL';

                  return (
                    <tr
                      key={animal.id}
                      className={cn(
                        'flex flex-col md:table-row transition-colors border md:border-0 md:border-b rounded-xl md:rounded-none p-4 md:p-0 shadow-sm md:shadow-none',
                        isCullAlert
                          ? 'bg-rose-50/30 border-rose-200 md:border-slate-100 dark:bg-rose-900/10 dark:border-rose-900/30'
                          : apto
                            ? 'bg-pink-50/30 border-pink-200 md:border-slate-100 dark:bg-pink-900/10 dark:border-pink-900/30'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 md:border-slate-100 dark:md:border-slate-800 md:hover:bg-slate-50/50 dark:md:hover:bg-slate-800/50'
                      )}
                    >
                      {/* Arete / Genética */}
                      <td className="md:px-5 md:py-4 flex items-center justify-between md:table-cell border-b border-slate-50 dark:border-slate-800 md:border-none pb-3 md:pb-0 mb-3 md:mb-0">
                        <span className="md:hidden text-[10px] font-bold text-slate-400 uppercase">
                          Arete / Genética
                        </span>
                        <div className="flex items-center gap-3">
                          <div className="hidden md:flex w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-900/20 items-center justify-center text-emerald-600 shrink-0">
                            <PawPrint size={16} />
                          </div>
                          <div className="flex flex-col items-end md:items-start">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {animal.name}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              Raza {animal.breed} ·{' '}
                              <span
                                className={cn(
                                  'font-bold',
                                  animal.gender === 'HEMBRA'
                                    ? 'text-pink-500'
                                    : 'text-blue-500'
                                )}
                              >
                                {animal.gender}
                              </span>
                            </span>
                            {animal.litterCode && (
                              <span className="text-[10px] text-slate-400">
                                Camada: {animal.litterCode}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Nacimiento / Edad */}
                      <td className="md:px-5 md:py-4 flex items-center justify-between md:table-cell border-b border-slate-50 dark:border-slate-800 md:border-none pb-3 md:pb-0 mb-3 md:mb-0">
                        <span className="md:hidden text-[10px] font-bold text-slate-400 uppercase">
                          Nacimiento / Edad
                        </span>
                        <div className="flex flex-col items-end md:items-start">
                          <span className="font-mono text-sm font-bold text-slate-800 dark:text-slate-100">
                            {animal.age?.label || '—'}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Nac: {formatCalendarDate(animal.birthDate)}
                          </span>
                        </div>
                      </td>

                      {/* Peso / Empadre Estricto */}
                      <td className="md:px-5 md:py-4 flex items-center justify-between md:table-cell border-b border-slate-50 dark:border-slate-800 md:border-none pb-3 md:pb-0 mb-3 md:mb-0">
                        <span className="md:hidden text-[10px] font-bold text-slate-400 uppercase">
                          Peso / Empadre
                        </span>
                        <div className="flex flex-col items-end md:items-start gap-1">
                          <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                            {animal.currentWeight} g
                          </span>
                          {apto ? (
                            <span
                              title={`Cumple empadre estricto: mín. ${animal.mating?.minWeight} g y ${animal.mating?.minAgeDays} días`}
                              className="inline-flex items-center gap-1 bg-pink-100 dark:bg-pink-500/20 text-pink-700 dark:text-pink-300 text-[10px] px-2 py-0.5 rounded-full font-bold"
                            >
                              <Heart size={10} /> APTO EMPADRE
                            </span>
                          ) : maternal?.inLactationRest ? (
                            <span className="inline-flex items-center gap-1 bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
                              <Clock size={10} /> LACTANCIA ({maternal.lactationDaysRemaining}d)
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">
                              Mín. {animal.mating?.minWeight} g · {animal.mating?.minAgeDays}d
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Partos / Selección */}
                      <td className="md:px-5 md:py-4 flex items-center justify-between md:table-cell border-b border-slate-50 dark:border-slate-800 md:border-none pb-3 md:pb-0 mb-3 md:mb-0">
                        <span className="md:hidden text-[10px] font-bold text-slate-400 uppercase">
                          Partos / Selección
                        </span>
                        {animal.gender === 'HEMBRA' && maternal ? (
                          <div className="flex flex-col items-end md:items-start gap-1">
                            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">
                              {maternal.partosCount} / {TARGET_MAX_BIRTHS} partos
                              {maternal.avgBornAlive !== null && (
                                <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                                  {' '}
                                  · {maternal.avgBornAlive} crías/p
                                </span>
                              )}
                            </span>
                            {renderMaternalBadge(maternal)}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No aplica (Macho)</span>
                        )}
                      </td>

                      {/* Estado */}
                      <td className="md:px-5 md:py-4 flex items-center justify-between md:table-cell border-b border-slate-50 dark:border-slate-800 md:border-none pb-3 md:pb-0 mb-3 md:mb-0">
                        <span className="md:hidden text-[10px] font-bold text-slate-400 uppercase">
                          Estado
                        </span>
                        <div className="flex flex-col items-end md:items-start gap-1">
                          <span
                            className={cn(
                              'px-3 py-1 text-[10px] md:text-xs font-bold rounded-full border',
                              animal.status === 'HEALTHY'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : animal.status === 'SOLD'
                                  ? 'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                                  : animal.status === 'SICK'
                                    ? 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                    : 'bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                            )}
                          >
                            {animal.status === 'HEALTHY'
                              ? 'ACTIVO'
                              : animal.status === 'SICK'
                                ? 'ENFERMO / TRATAMIENTO'
                                : animal.status === 'SOLD'
                                  ? 'VENDIDO'
                                  : 'MORTALIDAD'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium uppercase">
                            {animal.purpose}
                          </span>
                        </div>
                      </td>

                      {/* Acciones */}
                      <td className="md:px-5 md:py-4 flex items-center justify-between md:table-cell pt-1 md:pt-0">
                        <span className="md:hidden text-[10px] font-bold text-slate-400 uppercase">
                          Acciones
                        </span>
                        <div className="flex justify-end gap-2 md:gap-3">
                          <button
                            type="button"
                            onClick={() => handleEditClick(animal)}
                            aria-label={`Editar animal ${animal.name}`}
                            className="p-2 bg-slate-50 dark:bg-slate-800 md:bg-transparent dark:md:bg-transparent text-slate-400 hover:text-blue-600 rounded-lg transition-colors border border-slate-200 dark:border-slate-700 md:border-none"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(animal.id, animal.name)}
                            aria-label={`Eliminar animal ${animal.name}`}
                            className="p-2 bg-slate-50 dark:bg-slate-800 md:bg-transparent dark:md:bg-transparent text-slate-400 hover:text-red-600 rounded-lg transition-colors border border-slate-200 dark:border-slate-700 md:border-none"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="6"
                    className="px-6 py-8 text-center text-slate-400 font-medium"
                  >
                    {loading
                      ? 'Cargando registros...'
                      : searchTerm
                        ? 'No se encontraron cuyes.'
                        : 'No hay cuyes registrados.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {showModal && (
        <div
          className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[60] p-4"
          role="presentation"
        >
          <div
            className="bg-white dark:bg-slate-950 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800"
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
          >
            <div className="flex justify-between items-center p-5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950 shrink-0">
              <h3
                id={modalTitleId}
                className="font-bold text-lg text-slate-800 dark:text-white"
              >
                {editingId ? 'Editar Registro' : 'Registrar Nuevo Cuy'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Cerrar modal de animal"
                className="text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 p-1 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <X size={20} aria-hidden="true" focusable="false" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <form onSubmit={handleSubmit} className="space-y-4">
                {errorMsg && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-900/50 text-sm font-bold text-rose-700 dark:text-rose-300"
                  >
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      N° Arete / Código Identificador
                    </label>
                    <input
                      ref={firstModalFieldRef}
                      required
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      placeholder="Ej: 35622 o LOTE-A-01"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Especie
                    </label>
                    <input
                      type="text"
                      value="Cuy"
                      readOnly
                      aria-readonly="true"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 rounded-lg cursor-not-allowed font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Raza / Genética
                    </label>
                    <select
                      required
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      value={formData.breed}
                      onChange={(e) =>
                        setFormData({ ...formData, breed: e.target.value })
                      }
                    >
                      <option value="">Seleccione raza...</option>
                      {hasCustomBreed && (
                        <option value={formData.breed}>{formData.breed}</option>
                      )}
                      {breedOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Sexo
                    </label>
                    <select
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      value={formData.gender}
                      onChange={(e) =>
                        setFormData({ ...formData, gender: e.target.value })
                      }
                    >
                      <option value="HEMBRA">Hembra</option>
                      <option value="MACHO">Macho</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Código de Camada (Opcional)
                    </label>
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      placeholder="Ej: CAM-001"
                      value={formData.litterCode}
                      onChange={(e) =>
                        setFormData({ ...formData, litterCode: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Fecha Nacimiento
                    </label>
                    <input
                      required
                      type="date"
                      max={getTodayInputValue()}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500 text-sm"
                      value={formData.birthDate}
                      onChange={(e) =>
                        setFormData({ ...formData, birthDate: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Peso en Gramos (g)
                    </label>
                    <input
                      required
                      type="number"
                      step="1"
                      min="1"
                      max="5000"
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      placeholder="Ej: 750"
                      value={formData.currentWeight}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          currentWeight: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Estado en Inventario
                    </label>
                    <select
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      value={formData.status}
                      onChange={(e) =>
                        setFormData({ ...formData, status: e.target.value })
                      }
                    >
                      <option value="HEALTHY">🟢 Activo en Granja</option>
                      <option value="SICK">🟡 Enfermo / Tratamiento</option>
                      <option value="SOLD">🔵 Vendido / Saca</option>
                      <option value="DECEASED">🔴 Mortalidad (Baja)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                      Propósito
                    </label>
                    <select
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 dark:bg-slate-900 rounded-lg outline-none focus:border-emerald-500"
                      value={formData.purpose}
                      onChange={(e) =>
                        setFormData({ ...formData, purpose: e.target.value })
                      }
                    >
                      <option value="Engorde">Producción / Engorde</option>
                      <option value="Reproductor">Plantel Reproductor</option>
                      <option value="Descarte">Descarte</option>
                    </select>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/70 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                  Criterio estricto de empadre para{' '}
                  <strong>{formData.breed || 'esta raza'}</strong> ({formData.gender}):{' '}
                  <strong>≥ {selectedMinWeight} g</strong>,{' '}
                  <strong>≥ {selectedMinAge} días</strong>, sano, &lt; 5 partos y sin lactancia activa.
                </p>

                <div className="pt-4 flex flex-col sm:flex-row justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="w-full sm:w-auto px-5 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 text-sm font-bold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors shadow-sm"
                  >
                    {editingId ? 'Guardar Cambios' : 'Registrar en Inventario'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
