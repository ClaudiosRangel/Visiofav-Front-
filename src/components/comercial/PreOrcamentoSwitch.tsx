'use client'
/**
 * Liga/desliga o botão "Solicitar pré-cálculo" da Pré-impressão (flag da empresa).
 * Desligado por padrão: o pré-orçamento fica oculto e pode voltar a qualquer momento.
 */
import { useEffect, useState } from 'react'
import { Paper, Switch } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { api } from '@/lib/api'

export default function PreOrcamentoSwitch() {
  const [ligado, setLigado] = useState<boolean | null>(null)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    api.get('/orcamento-grafico/comercial/configuracao')
      .then((r) => setLigado(!!r.data?.preOrcamentoVisivel))
      .catch(() => setLigado(false))
  }, [])

  async function alterar(v: boolean) {
    setSalvando(true)
    try {
      const { data } = await api.put('/orcamento-grafico/comercial/configuracao', { preOrcamentoVisivel: v })
      setLigado(!!data?.preOrcamentoVisivel)
      notifications.show({ color: 'green', message: v ? 'Pré-orçamento visível na Pré-impressão.' : 'Pré-orçamento oculto na Pré-impressão.' })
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
        label="Exibir o pré-orçamento (pré-cálculo) na Pré-impressão"
        description="Desligado por padrão. Ao ligar, o botão para solicitar o pré-cálculo volta a aparecer."
      />
    </Paper>
  )
}
