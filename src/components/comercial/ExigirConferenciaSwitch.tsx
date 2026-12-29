'use client'
/**
 * Liga/desliga a exigência de conferência do cálculo para efetivar o pedido (parâmetro da empresa).
 * Desligado por padrão: com a chave desligada, o pedido pode ser efetivado sem conferência
 * (o fluxo "enviar para conferência" continua disponível, só não é obrigatório).
 */
import { useEffect, useState } from 'react'
import { Paper, Switch } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

export default function ExigirConferenciaSwitch() {
  const [ligado, setLigado] = useState<boolean | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    api.get('/orcamento-grafico/comercial/configuracao')
      .then((r) => setLigado(!!r.data?.exigirConferenciaCalculo))
      .catch(() => setLigado(false))
  }, [])

  async function alterar(v: boolean) {
    setSalvando(true)
    try {
      const { data } = await api.put('/orcamento-grafico/comercial/configuracao', { exigirConferenciaCalculo: v })
      setLigado(!!data?.exigirConferenciaCalculo)
      notifications.show({
        color: 'green',
        message: v ? 'Agora o pedido só é efetivado com o cálculo conferido.' : 'A conferência do cálculo deixou de ser obrigatória.',
      })
    } catch (e) {
      const m = (e as { response?: { data?: { message?: string } } }).response?.data?.message
      notifications.show({ color: 'red', message: m || 'Não foi possível salvar a configuração.' })
    } finally {
      setSalvando(false)
    }
  }

  if (ligado === null) return null
  return (
    <Paper withBorder p="sm" radius="md">
      <Switch
        checked={ligado}
        disabled={salvando}
        onChange={(e) => { void alterar(e.currentTarget.checked) }}
        label="Exigir conferência do cálculo para efetivar o pedido"
        description="Desligado por padrão. Ao ligar, o Comercial pede a conferência após o aceite do cliente e o pedido só é efetivado depois que o orçamentista conferir com o PIN."
      />
    </Paper>
  )
}
