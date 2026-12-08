import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PERIMETER_FIELDS } from '@/lib/constants'
import { unwrap } from '@/lib/errors'
import { addDays, startOfWeek, toISODate } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { BodyMeasurement } from '@/lib/types'

// ---------------------------------------------------------------------------
// Medidas corporales
// ---------------------------------------------------------------------------

export function useMeasurements(clientId: string | undefined, opts: { from?: string } = {}) {
  return useQuery({
    queryKey: ['measurements', clientId, opts],
    enabled: !!clientId,
    queryFn: async () => {
      let q = supabase
        .from('body_measurements')
        .select('*')
        .eq('client_id', clientId!)
        .order('measured_on', { ascending: false })
        .order('created_at', { ascending: false })
      if (opts.from) q = q.gte('measured_on', opts.from)
      return unwrap(await q) as BodyMeasurement[]
    },
  })
}

type MeasurementInput = Partial<Omit<BodyMeasurement, 'id' | 'created_at'>> & { client_id: string; measured_on: string }

/**
 * Guarda el registro de un día (uno por cliente y día). Solo se envían los campos indicados,
 * así anotar el peso no borra los perímetros de ese día y viceversa.
 */
export function useSaveMeasurement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...m }: MeasurementInput & { id?: string }) =>
      unwrap(
        await (id
          ? supabase.from('body_measurements').update(m).eq('id', id).select().single()
          : supabase.from('body_measurements').upsert(m, { onConflict: 'client_id,measured_on' }).select().single()),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['measurements'] }),
  })
}

export const hasPerimeters = (m: BodyMeasurement) => PERIMETER_FIELDS.some((f) => m[f.key] != null)

/** Registro con perímetros de la semana (lunes a domingo) que contiene la fecha dada. */
export function weeklyMeasures(measurements: BodyMeasurement[], d: Date = new Date()) {
  const from = toISODate(startOfWeek(d))
  const to = toISODate(addDays(startOfWeek(d), 6))
  return { from, to, entry: measurements.find((m) => m.measured_on >= from && m.measured_on <= to && hasPerimeters(m)) }
}

export function useDeleteMeasurement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('body_measurements').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['measurements'] }),
  })
}
