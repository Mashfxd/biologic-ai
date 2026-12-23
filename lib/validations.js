// lib/validations.js
import { z } from 'zod';
import { MIN_PASSWORD_LENGTH } from './constants.mjs';
import { getTodayCalendarDateUTC, toCalendarDateUTC } from './dates.mjs';

const calendarDateSchema = (message) =>
  z.coerce.date({ message }).transform((value) => toCalendarDateUTC(value));

export const animalSchema = z.object({
  name: z.string().trim().min(1, 'El código o nombre es obligatorio').max(100),

  species: z
    .literal('Cuy', {
      message: 'Esta versión solo permite registrar animales de especie Cuy',
    })
    .default('Cuy'),

  breed: z.string().trim().min(1, 'La raza es obligatoria').max(80),

  birthDate: calendarDateSchema('La fecha de nacimiento no es válida').refine(
    (date) => date <= getTodayCalendarDateUTC(),
    'La fecha de nacimiento no puede ser futura'
  ),

  gender: z.enum(['HEMBRA', 'MACHO'], {
    message: 'El sexo debe ser HEMBRA o MACHO',
  }),

  status: z.enum(['HEALTHY', 'SICK', 'SOLD', 'DECEASED'], {
    message: 'El estado no es válido',
  }),

  purpose: z.string().trim().max(60).optional().default('Engorde'),

  litterCode: z.string().trim().max(60).optional().nullable(),

  currentWeight: z.coerce
    .number()
    .positive('El peso debe ser mayor a 0')
    .max(5000, 'El peso excede el rango esperado para cuyes (máx. 5 000 g)'),
});

export const healthLogSchema = z.object({
  animal_id: z.coerce
    .number()
    .int('ID de animal inválido')
    .positive('ID de animal inválido'),

  diagnostic: z
    .string()
    .trim()
    .min(3, 'El diagnóstico es muy corto')
    .max(250, 'El diagnóstico es demasiado largo'),

  treatment: z
    .string()
    .trim()
    .min(3, 'Especifique el tratamiento')
    .max(500, 'El tratamiento es demasiado largo'),

  date: calendarDateSchema('La fecha no es válida'),
});

export const feedingLogSchema = z.object({
  animal_id: z.coerce
    .number()
    .int('ID de animal inválido')
    .positive('ID de animal inválido'),

  food_type: z
    .string()
    .trim()
    .min(1, 'El tipo de alimento es obligatorio')
    .max(120),

  quantity: z.coerce
    .number()
    .positive('La cantidad debe ser mayor a 0')
    .max(1000, 'La cantidad excede el máximo permitido'),

  date: calendarDateSchema('La fecha no es válida'),
});

export const growthLogSchema = z.object({
  animal_id: z.coerce
    .number()
    .int('ID de animal inválido')
    .positive('ID de animal inválido'),

  weight: z.coerce
    .number()
    .positive('El peso debe ser mayor a 0')
    .max(50000, 'El peso excede el rango esperado'),

  date: calendarDateSchema('La fecha no es válida'),
});

export const productionSchema = z.object({
  poza: z.string().trim().min(1, 'La poza es obligatoria').max(60),

  motherId: z.coerce
    .number()
    .int('El ID de la madre debe ser un número entero')
    .positive('La madre es obligatoria'),

  fatherId: z
    .union([
      z.coerce.number().int().positive(),
      z.literal(''),
      z.null(),
      z.undefined(),
    ])
    .optional(),

  matingDate: z
    .union([
      calendarDateSchema('La fecha de empadre no es válida'),
      z.literal(''),
      z.null(),
      z.undefined(),
    ])
    .optional(),

  birthDate: calendarDateSchema('La fecha de parto no es válida'),

  bornAlive: z.coerce
    .number()
    .int('Los nacidos vivos deben ser un número entero')
    .min(0, 'Los nacidos vivos no pueden ser negativos')
    .max(50),

  bornDead: z.coerce
    .number()
    .int('Los nacidos muertos deben ser un número entero')
    .min(0, 'Los nacidos muertos no pueden ser negativos')
    .max(50)
    .default(0),

  avgBirthWeight: z.coerce
    .number()
    .positive('El peso promedio debe ser mayor a 0')
    .max(5000),

  observations: z.string().trim().max(500).optional(),
});

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'El usuario es obligatorio').max(60),
  password: z.string().min(1, 'La contraseña es obligatoria').max(128),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'El usuario debe tener al menos 3 caracteres')
    .max(40),
  email: z.string().trim().email('Email inválido').max(120),
  password: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`
    )
    .max(128),
  role: z.enum(['ADMIN', 'OPERATOR']).default('OPERATOR'),
});

export const updateUserSchema = z.object({
  id: z.coerce.number().int().positive('ID inválido'),
  username: z
    .string()
    .trim()
    .min(3, 'El usuario debe tener al menos 3 caracteres')
    .max(40),
  email: z.string().trim().email('Email inválido').max(120),
  role: z.enum(['ADMIN', 'OPERATOR']),
  password: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`
    )
    .max(128)
    .optional()
    .or(z.literal('')),
});