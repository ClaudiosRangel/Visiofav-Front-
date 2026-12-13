'use client'
/**
 * Campo "Explique a arte": o representante digita e/ou grava um áudio descrevendo
 * o que deseja (nova arte ou alteração). Opcional.
 */
import { ActionIcon, Box, Button, Group, Stack, Text, Textarea } from '@mantine/core'
import { IconMicrophone, IconPlayerStopFilled, IconTrash } from '@tabler/icons-react'
import { MAX_SEG_AUDIO, formatarSegundos, type useGravadorAudio } from '@/components/comercial/useGravadorAudio'

type Gravador = ReturnType<typeof useGravadorAudio>

export default function ExplicacaoArte({
  titulo, texto, onTexto, gravador,
}: {
  titulo: string
  texto: string
  onTexto: (v: string) => void
  gravador: Gravador
}) {
  return (
    <Stack gap="xs">
      <Textarea
        label={titulo}
        description="Escreva o que você quer, ou grave um áudio explicando. Os dois são opcionais."
        placeholder="Ex.: logo no topo, fundo azul, trocar a frase do verso..."
        autosize minRows={3} maxRows={8} maxLength={4000}
        value={texto} onChange={(e) => onTexto(e.currentTarget.value)}
      />
      {gravador.gravando ? (
        <Group gap="xs" wrap="nowrap">
          <Box style={{ width: 10, height: 10, borderRadius: 999, background: 'var(--mantine-color-red-6)' }} />
          <Text size="sm" fw={600}>Gravando {formatarSegundos(gravador.segundos)} / {formatarSegundos(MAX_SEG_AUDIO)}</Text>
          <Box style={{ flex: 1 }} />
          <Button size="xs" variant="default" onClick={gravador.cancelar}>Cancelar</Button>
          <Button size="xs" color="red" leftSection={<IconPlayerStopFilled size={14} />} onClick={gravador.parar}>Parar</Button>
        </Group>
      ) : gravador.audio ? (
        <Group gap="xs" wrap="nowrap" align="center">
          <audio controls src={gravador.audio.url} style={{ height: 36, flex: 1, minWidth: 0 }} />
          <ActionIcon variant="subtle" color="red" aria-label="Apagar áudio" onClick={gravador.apagar}><IconTrash size={18} /></ActionIcon>
        </Group>
      ) : gravador.suportado ? (
        <Group>
          <Button variant="light" leftSection={<IconMicrophone size={16} />} onClick={() => void gravador.iniciar()}>
            Gravar áudio
          </Button>
          <Text size="xs" c="dimmed">Até {Math.floor(MAX_SEG_AUDIO / 60)} min</Text>
        </Group>
      ) : (
        <Text size="xs" c="dimmed">Este aparelho não permite gravar áudio; descreva por texto.</Text>
      )}
      {gravador.erro && <Text size="xs" c="red">{gravador.erro}</Text>}
    </Stack>
  )
}
