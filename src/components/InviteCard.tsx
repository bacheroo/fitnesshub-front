import { Copy, KeyRound, Trash2 } from 'lucide-react'
import { useCreateInvite, useDeleteInvite, useInviteCodes } from '@/api/people'
import { useMe } from '@/auth/AuthProvider'
import { Badge, Button, Card, CardHeader, IconButton } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { formatDate } from '@/lib/format'

export function InviteCard() {
  const me = useMe()
  const toast = useToast()
  const { data: codes } = useInviteCodes()
  const create = useCreateInvite(me.id)
  const del = useDeleteInvite()
  const now = new Date().toISOString()
  const pending = (codes ?? []).filter((c) => !c.used_by && c.expires_at > now)

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      toast.success('Código copiado')
    } catch {
      toast.error('No se ha podido copiar. Selecciona el código manualmente.')
    }
  }

  return (
    <Card>
      <CardHeader
        title="Invitar clientes"
        subtitle="Cada código sirve para un único cliente y caduca a los 14 días."
        action={
          <Button
            size="sm"
            loading={create.isPending}
            onClick={async () => {
              try {
                const c = await create.mutateAsync()
                toast.success(`Código ${c.code} creado`)
              } catch (err) {
                toast.error(err)
              }
            }}
          >
            <KeyRound className="size-4" /> Generar código
          </Button>
        }
      />
      <div className="p-5">
        {pending.length ? (
          <ul className="flex flex-col gap-2">
            {pending.map((c) => (
              <li key={c.code} className="flex items-center gap-3 rounded-xl bg-canvas px-3 py-2">
                <span className="font-mono text-lg font-bold tracking-[0.2em] select-all">{c.code}</span>
                <Badge>caduca {formatDate(c.expires_at)}</Badge>
                <span className="flex-1" />
                <IconButton label={`Copiar código ${c.code}`} onClick={() => copy(c.code)}>
                  <Copy className="size-4" />
                </IconButton>
                <IconButton label={`Anular código ${c.code}`} onClick={() => del.mutate(c.code, { onError: (e) => toast.error(e) })}>
                  <Trash2 className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No tienes códigos pendientes. Genera uno y compártelo con tu cliente.</p>
        )}
      </div>
    </Card>
  )
}
