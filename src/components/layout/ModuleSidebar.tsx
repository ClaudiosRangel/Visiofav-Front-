'use client'

import { useState, useEffect } from 'react'
import { UnstyledButton, Stack, Text, Divider, Collapse, Tooltip, Menu, ActionIcon, Drawer } from '@mantine/core'
import {
  IconArrowLeft, IconChevronDown, IconChevronRight, IconChevronLeft,
  // Compras
  IconFileText, IconTruckDelivery, IconArrowBack, IconArrowsExchange, IconUsers, IconBuildingStore,
  // Vendas
  IconReceipt, IconCash, IconTags, IconChartBar, IconUserCircle, IconFileDescription, IconReportAnalytics, IconCheck,
  // Financeiro
  IconCreditCard, IconWallet, IconBook2,
  // Fiscal
  IconFileInvoice, IconTruck, IconCalculator, IconSearch, IconHash, IconMail,
  // Cobrança bancária
  IconBuildingBank, IconQrcode,
  // WMS
  IconHome, IconPackage, IconClipboardCheck, IconBarcode, IconBuildingWarehouse, IconArrowsExchange as IconMovim, IconSettings,
  IconEye, IconDatabase, IconAlertCircle, IconHistory, IconClockPause, IconLock,
  // Integração
  IconKey, IconWebhook, IconUpload, IconCloudDownload, IconDownload, IconPlugConnected,
  // PCP
  IconAssembly, IconListDetails, IconCalendarEvent, IconRoute, IconSitemap, IconTool, IconClock, IconPalette, IconLink, IconCategory, IconGauge,
  // Orçamento Gráfico / Comercial
  IconScissors, IconInbox, IconPhoto,
  // Hierarquia Mercadológica Fase 2
  IconWand,
  // Configurador
  IconBuilding, IconBell,
  // Portal Representante
  IconUserCheck,
} from '@tabler/icons-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEmpresaAtual, deveExibirLinkKardex } from '@/hooks/useEmpresaAtual'
import { getUserPerfil } from '@/hooks/usePerfilGuard'
import { voltarParaModulos, abrirOuFocarAba } from '@/lib/abasModulo'
import { useModuleSidebarCollapsed, useMobileMenuStore } from '@/lib/moduleSidebarStore'
import { confirmarNavegacaoOuBloquear } from '@/lib/navigationGuardStore'
import { filtrarEntriesWms } from '@/lib/wms-menu-filter'

interface NavItem {
  icon: React.ElementType
  label: string
  href: string
  /**
   * Quando true, o clique não navega na aba atual — em vez disso abre (ou
   * foca, se já aberta) uma única aba de instância própria, identificada por
   * `href`. Usado pelo PDV: cada clique em "PDV (Caixa)" no menu deve levar
   * para a mesma aba do caixa em vez de abrir/duplicar abas novas.
   */
  abrirEmAbaUnica?: boolean
}

interface NavGroup {
  label: string
  icon: React.ElementType
  items: NavItem[]
}

type MenuEntry = NavItem | NavGroup

function isGroup(entry: MenuEntry): entry is NavGroup {
  return 'items' in entry
}

interface ModuleConfig {
  title: string
  entries: MenuEntry[]
}

const MODULE_MENUS: Record<string, ModuleConfig> = {
  compras: {
    title: 'Compras',
    entries: [
      {
        label: 'Cadastros', icon: IconDatabase, items: [
          { icon: IconBuildingStore, label: 'Fornecedores', href: '/configurador/fornecedores' },
          { icon: IconPackage, label: 'Produtos', href: '/configurador/produtos' },
          // Rota própria do Compras (não /configurador/hierarquia) para não
          // trocar o contexto/sidebar para o WMS ao acessar por aqui.
          { icon: IconSitemap, label: 'Hierarquia Mercadológica', href: '/compras/hierarquia' },
          { icon: IconChartBar, label: 'Distribuição por Hierarquia', href: '/compras/hierarquia-relatorio' },
          { icon: IconWand, label: 'Migração da Hierarquia', href: '/compras/hierarquia-migracao' },
          { icon: IconUsers, label: 'Representantes', href: '/configurador/vendedores' },
        ],
      },
      { icon: IconClipboardCheck, label: 'Requisições de Compra', href: '/compras/requisicoes' },
      { icon: IconFileText, label: 'Pedidos de Compra', href: '/compras/pedidos' },
      { icon: IconUpload, label: 'Importar XML (NF-e)', href: '/compras/importar-xml' },
      { icon: IconTruckDelivery, label: 'Compras Efetivadas', href: '/compras/compras-efetivadas' },
      { icon: IconArrowBack, label: 'Devoluções', href: '/compras/devolucoes' },
      { icon: IconArrowsExchange, label: 'Transferências', href: '/compras/transferencias' },
    ],
  },
  vendas: {
    title: 'Vendas',
    entries: [
      {
        label: 'Cadastros', icon: IconDatabase, items: [
          { icon: IconUserCircle, label: 'Clientes', href: '/configurador/clientes' },
          { icon: IconUsers, label: 'Vendedores', href: '/configurador/vendedores' },
          { icon: IconTags, label: 'Tabelas de Preço', href: '/vendas/tabelas-preco' },
          { icon: IconTruck, label: 'Transportadoras', href: '/configurador/transportadoras' },
        ],
      },
      { icon: IconCash, label: 'PDV (Caixa)', href: '/vendas/pdv', abrirEmAbaUnica: true },
      { icon: IconFileDescription, label: 'Orçamentos', href: '/vendas/orcamentos' },
      { icon: IconReceipt, label: 'Pedidos de Venda', href: '/vendas/pedidos' },
      { icon: IconCash, label: 'Vendas Efetivadas', href: '/vendas/vendas-efetivadas' },
      { icon: IconArrowBack, label: 'Devoluções', href: '/vendas/devolucoes' },
      { icon: IconTruckDelivery, label: 'Entregas', href: '/vendas/entregas' },
      { icon: IconChartBar, label: 'Comissões', href: '/vendas/comissoes' },
      { icon: IconReportAnalytics, label: 'Relatórios', href: '/vendas/relatorios' },
      { icon: IconTags, label: 'Campanhas', href: '/vendas/campanhas' },
      { icon: IconChartBar, label: 'Metas Vendedores', href: '/vendas/metas' },
      { icon: IconCheck, label: 'Aprovações', href: '/vendas/aprovacoes' },
      // Prospectar Clientes — DESABILITADO temporariamente (aguardando decisão da
      // fonte de dados de CNPJ; ver docs/prospeccao-clientes.md). O módulo
      // backend, a tela (/vendas/prospeccao) e o script continuam prontos —
      // basta descomentar esta linha para reativar o acesso pelo menu.
      // { icon: IconRadar2, label: 'Prospectar Clientes', href: '/vendas/prospeccao' },
      { icon: IconPackage, label: 'Bonificações', href: '/vendas/bonificacoes' },
      { icon: IconClock, label: 'Encomendas', href: '/vendas/encomendas' },
      { icon: IconArrowsExchange, label: 'Consignadas', href: '/vendas/consignadas' },
      { icon: IconBuildingStore, label: 'E-commerce', href: '/vendas/ecommerce' },
    ],
  },
  financeiro: {
    title: 'Financeiro',
    entries: [
      { icon: IconReportAnalytics, label: 'Dashboard', href: '/financeiro/dashboard' },
      { icon: IconCreditCard, label: 'Contas a Pagar', href: '/financeiro/contas-pagar' },
      { icon: IconWallet, label: 'Contas a Receber', href: '/financeiro/contas-receber' },
      { icon: IconUsers, label: 'Fornecedores', href: '/configurador/fornecedores' },
      { icon: IconBuildingWarehouse, label: 'Contas Bancárias', href: '/financeiro/contas' },
      { icon: IconCash, label: 'Lançamentos de Caixa', href: '/financeiro/lancamentos' },
      { icon: IconFileDescription, label: 'Extrato de Conta', href: '/financeiro/extrato' },
      { icon: IconChartBar, label: 'Fluxo de Caixa', href: '/financeiro/fluxo-caixa' },
      { icon: IconChartBar, label: 'DRE Gerencial', href: '/financeiro/dre' },
      { icon: IconArrowsExchange, label: 'Conciliação', href: '/financeiro/conciliacao' },
      { icon: IconCategory, label: 'Categorias', href: '/financeiro/categorias' },
      { icon: IconSitemap, label: 'Centros de Custo', href: '/financeiro/centros-custo' },
      { icon: IconLock, label: 'Fechamento', href: '/financeiro/fechamento' },
      { icon: IconReportAnalytics, label: 'Relatórios', href: '/financeiro/relatorios' },
      { icon: IconFileText, label: 'Contratos/Parcelamentos', href: '/financeiro/contratos' },
      { icon: IconUsers, label: 'Folha de Pagamento', href: '/financeiro/folha' },
      { icon: IconBook2, label: 'Contabilidade', href: '/financeiro/contabil' },
      { icon: IconBuildingBank, label: 'Convênios Bancários', href: '/financeiro/convenios' },
      { icon: IconFileInvoice, label: 'Boletos', href: '/financeiro/boletos' },
      { icon: IconQrcode, label: 'PIX', href: '/financeiro/pix' },
      { icon: IconMail, label: 'Régua de Cobrança', href: '/financeiro/regua' },
      { icon: IconWallet, label: 'Adiantamentos', href: '/financeiro/adiantamentos' },
      { icon: IconLock, label: 'Controles e Auditoria', href: '/financeiro/controles' },
      { icon: IconUsers, label: 'Permissões do Financeiro', href: '/financeiro/permissoes' },
      { icon: IconFileDescription, label: 'Importar Títulos em Aberto', href: '/financeiro/importar-titulos' },
    ],
  },
  fiscal: {
    title: 'Fiscal',
    entries: [
      { icon: IconHome, label: 'Dashboard', href: '/fiscal/dashboard' },
      {
        label: 'Documentos', icon: IconFileInvoice, items: [
          { icon: IconFileInvoice, label: 'NF-e', href: '/fiscal/nfe' },
          { icon: IconReceipt, label: 'NFC-e', href: '/fiscal/nfce' },
          { icon: IconTruck, label: 'CT-e', href: '/fiscal/cte' },
          { icon: IconTruck, label: 'MDF-e', href: '/fiscal/mdfe' },
          { icon: IconTruck, label: 'MDF-e: Veículos e Motoristas', href: '/fiscal/mdfe/cadastros' },
          { icon: IconFileText, label: 'NFS-e', href: '/fiscal/nfse' },
        ],
      },
      {
        label: 'Motor Tributário', icon: IconCalculator, items: [
          { icon: IconCalculator, label: 'Regras', href: '/fiscal/motor-tributario' },
          { icon: IconSearch, label: 'Simular', href: '/fiscal/motor-tributario/simular' },
        ],
      },
      {
        label: 'Cadastros', icon: IconDatabase, items: [
          { icon: IconHash, label: 'NCM', href: '/fiscal/cadastros/ncm' },
          { icon: IconHash, label: 'CFOP', href: '/fiscal/cadastros/cfop' },
          { icon: IconHash, label: 'CEST', href: '/fiscal/cadastros/cest' },
          { icon: IconHash, label: 'CST/CSOSN', href: '/fiscal/cadastros/cst-csosn' },
          { icon: IconFileText, label: 'Natureza Operação', href: '/fiscal/cadastros/natureza-operacao' },
          { icon: IconPalette, label: 'Cores de Veículo', href: '/fiscal/cadastros/cores-veiculo' },
          { icon: IconFileText, label: 'Observações CT-e', href: '/fiscal/cadastros/observacoes-cte' },
          { icon: IconTruck, label: 'Tabela de Serviço', href: '/fiscal/cadastros/tabela-servico' },
          { icon: IconMail, label: 'E-mails Úteis', href: '/fiscal/cadastros/emails-uteis' },
        ],
      },
      {
        label: 'Obrigações', icon: IconClipboardCheck, items: [
          { icon: IconFileText, label: 'SPED', href: '/fiscal/sped' },
          { icon: IconChartBar, label: 'Apuração', href: '/fiscal/apuracao' },
          { icon: IconReceipt, label: 'Créditos IBS/CBS', href: '/fiscal/creditos-ibs-cbs' },
          { icon: IconChartBar, label: 'Apuração IBS/CBS', href: '/fiscal/apuracao-ibs-cbs' },
          { icon: IconFileText, label: 'Diagnóstico do cadastro', href: '/fiscal/diagnostico-cadastro' },
          { icon: IconReceipt, label: 'GNRE', href: '/fiscal/gnre' },
        ],
      },
      {
        label: 'Utilitários', icon: IconSettings, items: [
          { icon: IconKey, label: 'Certificados', href: '/fiscal/certificados' },
          { icon: IconAlertCircle, label: 'Contingência', href: '/fiscal/contingencia' },
          { icon: IconUpload, label: 'Importação XML', href: '/fiscal/importacao-xml' },
          { icon: IconDownload, label: 'Baixar / Enviar Arquivos', href: '/fiscal/exportar-xml' },
          { icon: IconCloudDownload, label: 'Notas do Fornecedor (DFe)', href: '/fiscal/distribuicao-dfe' },
          { icon: IconTruckDelivery, label: 'Manifesto Dest.', href: '/fiscal/manifesto-destinatario' },
          { icon: IconEye, label: 'Auditoria', href: '/fiscal/auditoria' },
          { icon: IconSettings, label: 'Config. CT-e', href: '/fiscal/cte/configuracoes' },
        ],
      },
    ],
  },
  wms: {
    title: 'WMS',
    entries: [
      { icon: IconHome, label: 'Dashboard', href: '/wms/dashboard' },

      // ── ENTRADA (Inbound) ──
      {
        label: 'Recebimento', icon: IconTruckDelivery, items: [
          { icon: IconClipboardCheck, label: 'Agenda de Docas', href: '/wms/agenda' },
          { icon: IconCalendarEvent, label: 'Agenda Avançada', href: '/wms/agenda-doca' },
          { icon: IconTruckDelivery, label: 'Portaria', href: '/wms/portaria' },
          { icon: IconTruckDelivery, label: 'Notas de Entrada', href: '/recebimento' },
          { icon: IconClipboardCheck, label: 'Conferência de Entrada', href: '/wms/conferencia-entrada' },
          { icon: IconBuildingWarehouse, label: 'Endereçamento', href: '/wms/enderecamento' },
          { icon: IconClockPause, label: 'Fila de Exceções', href: '/wms/fila-excecoes' },
          { icon: IconAlertCircle, label: 'Pendências CC-e', href: '/wms/pendencias-cce' },
        ],
      },

      // ── SAÍDA (Outbound) — Fluxo sequencial ──
      {
        label: 'Expedição', icon: IconPackage, items: [
          { icon: IconBarcode, label: 'Separação (Picking)', href: '/picking' },
          { icon: IconClipboardCheck, label: 'Conferência de Saída', href: '/wms/conferencia-saida' },
          { icon: IconPackage, label: 'Embalagem', href: '/expedicao' },
          { icon: IconTruckDelivery, label: 'Montagem de Carga', href: '/wms/montagem-carga' },
          { icon: IconTruck, label: 'Mapas de Carregamento', href: '/wms/mapas-carregamento' },
          { icon: IconArrowsExchange, label: 'Cross-Docking', href: '/wms/cross-dock' },
        ],
      },

      // ── ESTOQUE ──
      {
        label: 'Estoque', icon: IconBuildingWarehouse, items: [
          { icon: IconBuildingWarehouse, label: 'Consulta de Saldos', href: '/estoque' },
          { icon: IconBuildingWarehouse, label: 'Mapa do Armazém', href: '/wms/mapa' },
          { icon: IconBuildingWarehouse, label: 'Mapa 3D', href: '/wms/mapa-3d' },
          { icon: IconArrowsExchange, label: 'Transferência', href: '/wms/transferencia-endereco' },
          { icon: IconPackage, label: 'Ressuprimento', href: '/wms/ressuprimento' },
          { icon: IconPackage, label: 'Manutenção de Estoque', href: '/wms/manutencao-estoque' },
          { icon: IconClipboardCheck, label: 'Inventário', href: '/wms/inventario' },
          { icon: IconChartBar, label: 'Classificação ABC', href: '/wms/classificacao-abc' },
          { icon: IconLock, label: 'Bloqueios & Quarentena', href: '/wms/bloqueios' },
          { icon: IconArrowsExchange, label: 'Mudança de Picking', href: '/wms/picking/mudancas' },
        ],
      },
      {
        label: 'Almoxarifado', icon: IconPackage, items: [
          { icon: IconChartBar, label: 'Painel', href: '/almoxarifado/painel' },
          { icon: IconBuildingWarehouse, label: 'Saldos', href: '/almoxarifado/saldos' },
          { icon: IconClipboardCheck, label: 'Requisições', href: '/almoxarifado/requisicoes' },
          { icon: IconHistory, label: 'Histórico de Movimentos', href: '/almoxarifado/movimentos' },
          { icon: IconSettings, label: 'Configurações', href: '/almoxarifado/configuracoes' },
        ],
      },

      // ── OPERACIONAL ──
      {
        label: 'Operacional', icon: IconClipboardCheck, items: [
          { icon: IconClipboardCheck, label: 'Ordens de Serviço', href: '/wms/ordens-servico' },
          { icon: IconBarcode, label: 'Etiquetas', href: '/wms/etiquetas' },
        ],
      },

      // ── CONFIGURAÇÃO WMS ──
      {
        label: 'Configuração WMS', icon: IconSettings, items: [
          { icon: IconBarcode, label: 'Etiquetas ZPL', href: '/wms/etiquetas/templates' },
          { icon: IconBarcode, label: 'Impressoras', href: '/wms/etiquetas/impressoras' },
          { icon: IconBarcode, label: 'Fila de Impressão', href: '/wms/etiquetas/fila' },
          { icon: IconPlugConnected, label: 'Integração WMS', href: '/wms/configuracoes/integracao' },
          { icon: IconBuildingWarehouse, label: 'Endereçamento (Put-away)', href: '/wms/configuracoes/put-away' },
          { icon: IconSettings, label: 'Configuração de Menus', href: '/wms/configuracoes/menus' },
        ],
      },

      // ── FASE 2 — ESCALAR ──
      {
        label: 'Faturamento', icon: IconCash, items: [
          { icon: IconCash, label: 'Dashboard', href: '/wms/faturamento' },
          { icon: IconCash, label: 'Contratos', href: '/wms/faturamento/contratos' },
          { icon: IconCash, label: 'Faturas', href: '/wms/faturamento/faturas' },
          { icon: IconChartBar, label: 'Relatórios', href: '/wms/faturamento/relatorios' },
        ],
      },
      {
        label: 'Picking Zona', icon: IconPackage, items: [
          { icon: IconPackage, label: 'Zonas', href: '/wms/picking-zona' },
          { icon: IconPackage, label: 'Separadores', href: '/wms/picking-zona/separadores' },
          { icon: IconPackage, label: 'Painel', href: '/wms/picking-zona/painel' },
          { icon: IconPackage, label: 'Dividir Onda', href: '/wms/picking-zona/dividir-onda' },
        ],
      },
      {
        label: 'LMS', icon: IconChartBar, items: [
          { icon: IconChartBar, label: 'Dashboard', href: '/wms/lms' },
          { icon: IconChartBar, label: 'Metas', href: '/wms/lms/metas' },
          { icon: IconChartBar, label: 'Ranking', href: '/wms/lms/ranking' },
          { icon: IconChartBar, label: 'Incentivos', href: '/wms/lms/incentivos' },
          { icon: IconChartBar, label: 'Pausas', href: '/wms/lms/pausas' },
        ],
      },
      {
        label: 'Pátio', icon: IconTruckDelivery, items: [
          { icon: IconTruckDelivery, label: 'Painel', href: '/wms/patio' },
          { icon: IconTruckDelivery, label: 'Entrada', href: '/wms/patio/entrada' },
          { icon: IconTruckDelivery, label: 'Fila', href: '/wms/patio/fila' },
          { icon: IconTruckDelivery, label: 'Chamada Doca', href: '/wms/patio/chamada' },
          { icon: IconTruckDelivery, label: 'Relatórios', href: '/wms/patio/relatorios' },
          { icon: IconSettings, label: 'Configuração', href: '/wms/patio/config' },
        ],
      },
      {
        label: 'Multi-CD', icon: IconArrowsExchange, items: [
          { icon: IconArrowsExchange, label: 'Transferências', href: '/wms/multi-cd' },
          { icon: IconArrowsExchange, label: 'Nova Solicitação', href: '/wms/multi-cd/nova-solicitacao' },
          { icon: IconArrowsExchange, label: 'Estoque Trânsito', href: '/wms/multi-cd/transito' },
          { icon: IconArrowsExchange, label: 'Aprovações', href: '/wms/multi-cd/aprovacoes' },
        ],
      },

      // ── FASE 3 — DIFERENCIAR ──
      {
        label: 'Demanda/IA', icon: IconChartBar, items: [
          { icon: IconChartBar, label: 'Dashboard', href: '/wms/demanda' },
          { icon: IconChartBar, label: 'Classificação ABC', href: '/wms/demanda/abc' },
          { icon: IconChartBar, label: 'Slotting', href: '/wms/demanda/slotting' },
          { icon: IconChartBar, label: 'Previsões', href: '/wms/demanda/previsoes' },
          { icon: IconChartBar, label: 'Simulação', href: '/wms/demanda/simulacao' },
        ],
      },
      {
        label: 'BI Avançado', icon: IconChartBar, items: [
          { icon: IconChartBar, label: 'Dashboard', href: '/wms/bi' },
          { icon: IconCash, label: 'Custos', href: '/wms/bi/custos' },
          { icon: IconChartBar, label: 'Correlação', href: '/wms/bi/correlacao' },
          { icon: IconChartBar, label: 'Alertas', href: '/wms/bi/alertas' },
          { icon: IconSettings, label: 'Config Custos', href: '/wms/bi/config' },
        ],
      },
      {
        label: 'Wave Planning', icon: IconPackage, items: [
          { icon: IconPackage, label: 'Painel', href: '/wms/wave' },
          { icon: IconPackage, label: 'Regras', href: '/wms/wave/regras' },
          { icon: IconPackage, label: 'Simular', href: '/wms/wave/simular' },
          { icon: IconPackage, label: 'Planejamentos', href: '/wms/wave/planejamentos' },
        ],
      },
      {
        label: 'Portal 3PL', icon: IconEye, items: [
          { icon: IconEye, label: 'Admin Portal', href: '/wms/portal' },
          { icon: IconEye, label: 'Usuários', href: '/wms/portal/usuarios' },
          { icon: IconEye, label: 'Solicitações', href: '/wms/portal/solicitacoes' },
        ],
      },

      // ── RELATÓRIOS E GESTÃO ──
      {
        label: 'Gestão', icon: IconChartBar, items: [
          { icon: IconChartBar, label: 'KPI / SLA', href: '/wms/kpi' },
          { icon: IconChartBar, label: 'Relatórios WMS', href: '/wms/relatorios' },
          { icon: IconTruckDelivery, label: 'Relatórios Expedição', href: '/wms/relatorios-expedicao' },
          { icon: IconArrowBack, label: 'Devoluções', href: '/wms/logistica-reversa' },
          { icon: IconEye, label: 'Auditoria', href: '/wms/auditoria' },
        ],
      },

      // ── CADASTROS ──
      {
        label: 'Cadastros', icon: IconDatabase, items: [
          { icon: IconPackage, label: 'Produtos', href: '/wms/consulta/produtos' },
          { icon: IconBarcode, label: 'SKU / Embalagens', href: '/wms/sku' },
          { icon: IconSitemap, label: 'Hierarquia Mercadológica', href: '/configurador/hierarquia' },
          { icon: IconChartBar, label: 'Distribuição por Hierarquia', href: '/configurador/hierarquia-relatorio' },
          { icon: IconWand, label: 'Migração da Hierarquia', href: '/configurador/hierarquia-migracao' },
          { icon: IconDatabase, label: 'Dados Logísticos', href: '/wms/dados-logisticos' },
          { icon: IconTruckDelivery, label: 'Rotas', href: '/configurador/rotas' },
          { icon: IconBuildingStore, label: 'Fornecedores', href: '/wms/consulta/fornecedores' },
          { icon: IconTruck, label: 'Transportadoras', href: '/wms/consulta/transportadoras' },
          { icon: IconUserCircle, label: 'Clientes', href: '/wms/consulta/clientes' },
        ],
      },

      // ── CONFIGURAÇÕES ──
      {
        label: 'Configurações', icon: IconSettings, items: [
          { icon: IconSettings, label: 'Empresa', href: '/configurador/empresa' },
          { icon: IconSettings, label: 'Centros Distrib.', href: '/configurador/centros-distribuicao' },
          { icon: IconSettings, label: 'Depósitos', href: '/configurador/depositos' },
          { icon: IconSettings, label: 'Zonas', href: '/configurador/zonas' },
          { icon: IconSettings, label: 'Endereços', href: '/configurador/enderecos' },
          { icon: IconSettings, label: 'Estruturas', href: '/configurador/estruturas' },
          { icon: IconSettings, label: 'Docas', href: '/configurador/docas' },
          { icon: IconSettings, label: 'Equipamentos', href: '/configurador/equipamentos' },
          { icon: IconSettings, label: 'Funcionários', href: '/configurador/funcionarios' },
          { icon: IconSettings, label: 'Parâmetros', href: '/configurador/parametros' },
        ],
      },
    ],
  },
  configurador: {
    title: 'Configurador',
    entries: [
      { icon: IconBuilding, label: 'Empresa', href: '/configurador/empresa' },
      { icon: IconUsers, label: 'Vendedores', href: '/configurador/vendedores' },
      { icon: IconSettings, label: 'Tributação', href: '/configurador/tributacao' },
      { icon: IconBell, label: 'Notificações (Admin)', href: '/configurador/notificacoes' },
      {
        label: 'Integração', icon: IconKey, items: [
          { icon: IconKey, label: 'API Keys', href: '/configurador/integracao/api-keys' },
          { icon: IconWebhook, label: 'Webhooks', href: '/configurador/integracao/webhooks' },
          { icon: IconUpload, label: 'Importar', href: '/configurador/integracao/importar' },
        ],
      },
    ],
  },
  pcp: {
    title: 'PCP',
    entries: [
      { icon: IconHome, label: 'Dashboard', href: '/pcp/dashboard' },
      // Análise de Produção oculta do menu a pedido do usuário. A tela continua
      // acessível pela rota /pcp/analise-producao.
      { icon: IconInbox, label: 'Pedidos em Andamento', href: '/pcp/pedidos-andamento' },
      { icon: IconListDetails, label: 'Ordens de Produção', href: '/pcp/ordens-producao' },
      // Requisição de Corte agora é criada por botão na tela de Ordens de
      // Produção (não mais item de menu). A tela dedicada continua acessível
      // pela rota /pcp/ordens-producao/requisicoes-corte se necessário.
      { icon: IconUpload, label: 'Importar OP (PDF)', href: '/pcp/importar-op' },
      {
        label: 'Importador Calcgraf', icon: IconCloudDownload, items: [
          { icon: IconAlertCircle, label: 'Alterações Pendentes', href: '/pcp/importador-calcgraf/pendentes' },
          { icon: IconKey, label: 'Chaves do Agente', href: '/pcp/importador-calcgraf/api-keys' },
        ],
      },
      { icon: IconLink, label: 'De/Para (Vínculos)', href: '/pcp/de-para' },
      { icon: IconAssembly, label: 'Kanban', href: '/pcp/kanban' },
      { icon: IconCalendarEvent, label: 'Programação', href: '/pcp/programacao' },
      { icon: IconEye, label: 'Visão Geral Programação', href: '/pcp/visao-geral-programacao' },
      { icon: IconClock, label: 'Timeline de Produção', href: '/pcp/timeline' },
      { icon: IconCalendarEvent, label: 'Gantt de Produção', href: '/pcp/gantt' },
      { icon: IconEye, label: 'Quadro de Produção', href: '/pcp/quadro-producao' },
      { icon: IconEye, label: 'Painel de Produção (TV)', href: '/pcp/painel-producao' },
      { icon: IconClipboardCheck, label: 'Apontamentos', href: '/pcp/apontamentos' },
      { icon: IconGauge, label: 'Contagem por Contador', href: '/pcp/contagem' },
      { icon: IconPackage, label: 'Liberação de Materiais', href: '/pcp/liberacoes' },
      {
        label: 'Almoxarifado', icon: IconPackage, items: [
          { icon: IconChartBar, label: 'Painel', href: '/almoxarifado/painel' },
          { icon: IconBuildingWarehouse, label: 'Saldos', href: '/almoxarifado/saldos' },
          { icon: IconClipboardCheck, label: 'Requisições', href: '/almoxarifado/requisicoes' },
          { icon: IconHistory, label: 'Histórico de Movimentos', href: '/almoxarifado/movimentos' },
          { icon: IconSettings, label: 'Configurações', href: '/almoxarifado/configuracoes' },
        ],
      },
      { icon: IconArrowsExchange, label: 'Conversão de Unidades', href: '/pcp/conversao' },
      {
        label: 'Gerencial', icon: IconReportAnalytics, items: [
          { icon: IconReportAnalytics, label: 'Relatório Mensal de Produção', href: '/pcp/gerencial/producao-mensal' },
          { icon: IconDatabase, label: 'Mapa de Custos (RKW)', href: '/pcp/mapa-custo' },
          { icon: IconReportAnalytics, label: 'Análise Gerencial (RKW)', href: '/pcp/analise-gerencial' },
          { icon: IconClipboardCheck, label: 'Códigos de Parada', href: '/pcp/gerencial/codigos-parada' },
        ],
      },
      {
        label: 'Cadastros', icon: IconDatabase, items: [
          { icon: IconTool, label: 'Centros de Produção', href: '/pcp/cadastros/centros' },
          { icon: IconCategory, label: 'Tipo de Processo', href: '/pcp/cadastros/tipos-processo' },
          { icon: IconUserCheck, label: 'Perfis Operacionais', href: '/pcp/cadastros/perfis-operacionais' },
          { icon: IconUsers, label: 'Operadores do Checkout', href: '/pcp/cadastros/operadores' },
          { icon: IconPlugConnected, label: 'Dispositivos', href: '/pcp/cadastros/dispositivos' },
          { icon: IconTool, label: 'Recursos', href: '/pcp/cadastros/recursos' },
          { icon: IconClock, label: 'Turnos', href: '/pcp/cadastros/turnos' },
          { icon: IconClock, label: 'Exceções de Calendário', href: '/pcp/cadastros/excecoes-calendario' },
          { icon: IconSitemap, label: 'Estruturas (BOM)', href: '/pcp/cadastros/estruturas' },
          { icon: IconRoute, label: 'Roteiros', href: '/pcp/cadastros/roteiros' },
          { icon: IconPalette, label: 'Atributos Gráficos', href: '/pcp/cadastros/atributos-graficos' },
          { icon: IconPackage, label: 'Produtos (PCP)', href: '/pcp/cadastros/produtos' },
          { icon: IconSearch, label: 'Central do Produto', href: '/comercial/central-produto' },
        ],
      },
      { icon: IconSettings, label: 'Configuração PCP', href: '/pcp/configuracao' },
      {
        label: 'Permissões', icon: IconKey, items: [
          { icon: IconKey, label: 'Acesso (Menus)', href: '/pcp/permissoes/acesso' },
          { icon: IconSettings, label: 'Programação', href: '/pcp/permissoes' },
        ],
      },
      { icon: IconHistory, label: 'Logs de Auditoria', href: '/pcp/logs' },
    ],
  },
  // Módulo COMERCIAL — separado de Vendas (que cuida de pedido efetivado,
  // separação e faturamento). Aqui vive o funil pré-venda: orçamento gráfico,
  // conversão em pedido, aprovação de amostras/modelos e solicitações do
  // representante. (Ver docs/fluxo-comercial-orcamento-pcp-faturamento.md)
  'orcamento-grafico': {
    title: 'Comercial',
    entries: [
      // ── 1º: DASHBOARD (visão geral — item inicial do módulo) ──
      { icon: IconChartBar, label: 'Dashboard', href: '/orcamento-grafico/dashboard' },
      // ── 2º: PEDIDOS / PROPOSTAS (gestão central do funil, todas as origens) ──
      { icon: IconInbox, label: 'Pedidos / Propostas', href: '/orcamento-grafico/pedidos' },
      { icon: IconListDetails, label: 'Pipeline (Status)', href: '/orcamento-grafico/pipeline' },
      { icon: IconInbox, label: 'Alterações do representante', href: '/orcamento-grafico/alteracoes-rep' },
      { icon: IconListDetails, label: 'Pré-Impressão', href: '/orcamento-grafico/pre-impressao' },
      { icon: IconPhoto, label: 'Amostras / Modelos', href: '/orcamento-grafico/amostras' },
      { icon: IconSearch, label: 'Central do Produto', href: '/comercial/central-produto' },
      // ── 3º: ORÇAMENTO / CÁLCULO (o cálculo é iniciado via "Encaminhar" em Pedidos/Propostas) ──
      {
        label: 'Orçamento', icon: IconCalculator, items: [
          { icon: IconListDetails, label: 'Orçamentos', href: '/orcamento-grafico' },
          { icon: IconBook2, label: 'Cálculo Padrão', href: '/orcamento-grafico/biblioteca-calculos' },
        ],
      },
      { icon: IconLock, label: 'Permissões', href: '/orcamento-grafico/permissoes' },
      { icon: IconSitemap, label: 'Fluxos por Operação', href: '/orcamento-grafico/fluxos' },
    { icon: IconTool, label: 'Catálogo do Portal', href: '/orcamento-grafico/cadastros/catalogo-comercial' },
      {
        label: 'Cadastros', icon: IconDatabase, items: [
          { icon: IconPackage, label: 'Produtos', href: '/orcamento-grafico/cadastros/produtos' },
          { icon: IconCategory, label: 'Tipos de Plano', href: '/orcamento-grafico/cadastros/tipos-plano' },
          { icon: IconSitemap, label: 'Relações', href: '/orcamento-grafico/cadastros/relacoes' },
          { icon: IconListDetails, label: 'Itens Diversos', href: '/orcamento-grafico/cadastros/itens-diversos' },
          { icon: IconFileText, label: 'Campos Livres', href: '/orcamento-grafico/cadastros/campos-livres' },
          { icon: IconGauge, label: 'Ajustes de Produtividade', href: '/orcamento-grafico/cadastros/ajustes-produtividade' },
          { icon: IconChartBar, label: 'Quebras', href: '/orcamento-grafico/cadastros/quebras' },
          { icon: IconAssembly, label: 'Limites de Montagem', href: '/orcamento-grafico/cadastros/limites-montagem' },
          { icon: IconSettings, label: 'Parâmetros do Orçamento', href: '/orcamento-grafico/cadastros/parametros-orcamento' },
          { icon: IconListDetails, label: 'Séries', href: '/orcamento-grafico/cadastros/series' },
          { icon: IconPackage, label: 'Tipos de Embalagem', href: '/orcamento-grafico/cadastros/tipos-embalagem' },
          { icon: IconCash, label: 'Preços Materiais', href: '/orcamento-grafico/cadastros/precos-materiais' },
          { icon: IconPalette, label: 'Suportes', href: '/orcamento-grafico/cadastros/suportes' },
          { icon: IconCategory, label: 'Linhas de Produto', href: '/orcamento-grafico/cadastros/linhas-produto' },
          { icon: IconPackage, label: 'Materiais Microondulado', href: '/orcamento-grafico/cadastros/materiais-microondulado' },
          { icon: IconInbox, label: 'Coberturas de Tinta', href: '/orcamento-grafico/cadastros/coberturas-tinta' },
          { icon: IconPhoto, label: 'Processos de Impressão', href: '/orcamento-grafico/cadastros/processos-impressao' },
          { icon: IconTool, label: 'Materiais de Acabamento', href: '/orcamento-grafico/cadastros/materiais-acabamento' },
          { icon: IconScissors, label: 'Modelos de Faca (GCad)', href: '/orcamento-grafico/cadastros/modelos-faca' },
          { icon: IconScissors, label: 'Matrizes (Corte e Vinco)', href: '/orcamento-grafico/cadastros/matrizes-faca' },
          { icon: IconTool, label: 'Acabamentos', href: '/orcamento-grafico/cadastros/acabamentos' },
          { icon: IconChartBar, label: 'Parâmetros Perda', href: '/orcamento-grafico/cadastros/parametros-perda' },
          { icon: IconTags, label: 'Tabelas de Margem', href: '/orcamento-grafico/cadastros/tabelas-margem' },
          { icon: IconListDetails, label: 'Itens de Custo', href: '/orcamento-grafico/cadastros/itens-custo' },
          { icon: IconCalendarEvent, label: 'Tabelas de Custo', href: '/orcamento-grafico/cadastros/tabelas-custo' },
          { icon: IconReceipt, label: 'Tributação', href: '/orcamento-grafico/cadastros/tributacao' },
          { icon: IconFileDescription, label: 'Templates de Proposta', href: '/orcamento-grafico/cadastros/templates-proposta' },
          { icon: IconFileDescription, label: 'Editor de Templates', href: '/comercial/editor-visual' },
          { icon: IconCash, label: 'Prazos de Pagamento', href: '/orcamento-grafico/cadastros/prazos-pagamento' },
          { icon: IconUpload, label: 'Importar Preços (CSV)', href: '/orcamento-grafico/importar' },
        ],
      },
    ],
  },
  // Módulo GERENCIAL — visão executiva (CEO, diretoria, gerência autorizada).
  // As telas visíveis são filtradas pela permissão por tela (GET /gerencial/permissoes/minhas).
  gerencial: {
    title: 'Gerencial',
    entries: [
      { icon: IconGauge, label: 'Visão Executiva', href: '/gerencial' },
      { icon: IconChartBar, label: 'Comercial', href: '/gerencial/comercial' },
      { icon: IconCash, label: 'Rentabilidade', href: '/gerencial/rentabilidade' },
      { icon: IconArrowsExchange, label: 'Produção × Orçado', href: '/gerencial/producao-orcado' },
      { icon: IconAssembly, label: 'Produção', href: '/gerencial/producao' },
      { icon: IconWallet, label: 'Faturamento e Financeiro', href: '/gerencial/financeiro' },
      { icon: IconAlertCircle, label: 'Alertas', href: '/gerencial/alertas' },
      { icon: IconTags, label: 'Metas', href: '/gerencial/metas' },
      { icon: IconKey, label: 'Permissões', href: '/gerencial/permissoes' },
      {
        label: 'Relatórios do PCP', icon: IconReportAnalytics, items: [
          { icon: IconReportAnalytics, label: 'Relatório Mensal de Produção', href: '/pcp/gerencial/producao-mensal' },
          { icon: IconDatabase, label: 'Mapa de Custos (RKW)', href: '/pcp/mapa-custo' },
          { icon: IconReportAnalytics, label: 'Análise Gerencial (RKW)', href: '/pcp/analise-gerencial' },
        ],
      },
    ],
  },
  'portal-representante': {
    title: 'Portal Representante',
    entries: [
      { icon: IconUsers, label: 'Representantes', href: '/portal-representante/representantes' },
      { icon: IconFileText, label: 'Solicitações de Orçamento', href: '/portal-representante/solicitacoes-orcamento' },
      { icon: IconSettings, label: 'Configuração de Comissão', href: '/portal-representante/configuracao-comissao' },
      { icon: IconUserCheck, label: 'Aprovações de Clientes', href: '/portal-representante/aprovacoes-cliente' },
    ],
  },
}

/** Rótulo em português de cada módulo, para compor o título da aba do
 * navegador ("Vizor - <Módulo>") como fallback nas páginas que ainda não
 * definem seu próprio `document.title` mais específico — ver `(interna)/layout.tsx`. */
export const MODULE_LABELS: Record<string, string> = {
  compras: 'Compras',
  vendas: 'Vendas',
  financeiro: 'Financeiro',
  fiscal: 'Fiscal',
  wms: 'WMS',
  configurador: 'Configurador',
  pcp: 'PCP',
  'orcamento-grafico': 'Comercial',
  'portal-representante': 'Portal Representante',
  gerencial: 'Gerencial',
}

/**
 * Lista os itens do menu do WMS numa estrutura simples (grupo → itens), fonte
 * única reutilizada pela tela de Configuração de Menus (spec wms-configurar-menus).
 * Itens soltos (sem grupo) são agrupados sob o rótulo do próprio item.
 */
export interface ItemMenuWmsConfig {
  grupoLabel: string | null // null = item solto (ex.: Dashboard)
  label: string
  href: string
}

export function listarItensMenuWms(): ItemMenuWmsConfig[] {
  const wms = MODULE_MENUS['wms']
  if (!wms) return []
  const lista: ItemMenuWmsConfig[] = []
  for (const entry of wms.entries) {
    if (isGroup(entry)) {
      for (const item of entry.items) {
        lista.push({ grupoLabel: entry.label, label: item.label, href: item.href })
      }
    } else {
      lista.push({ grupoLabel: null, label: entry.label, href: entry.href })
    }
  }
  return lista
}

export function detectModule(pathname: string): string | null {
  // Solicitações de orçamento do representante aparecem no funil COMERCIAL.
  if (pathname.startsWith('/portal-representante/solicitacoes-orcamento')) return 'orcamento-grafico'
  if (pathname.startsWith('/portal-representante')) return 'portal-representante'
  if (pathname.startsWith('/orcamento-grafico')) return 'orcamento-grafico'
  if (pathname === '/gerencial' || pathname.startsWith('/gerencial/')) return 'gerencial'
  // Central do Produto/Acabado e Editor de Templates vivem sob /comercial e
  // pertencem ao módulo Comercial (também acessíveis pelo menu do PCP).
  if (pathname.startsWith('/comercial')) return 'orcamento-grafico'
  if (pathname.startsWith('/compras')) return 'compras'
  if (pathname.startsWith('/vendas')) return 'vendas'
  if (pathname.startsWith('/financeiro')) return 'financeiro'
  if (pathname.startsWith('/fiscal')) return 'fiscal'
  if (pathname.startsWith('/pcp')) return 'pcp'
  if (pathname.startsWith('/configurador/produtos')) return 'compras'
  if (pathname.startsWith('/configurador/fornecedores')) return 'compras'
  if (pathname.startsWith('/configurador/clientes')) return 'vendas'
  if (pathname.startsWith('/configurador/vendedores')) return 'vendas'
  if (pathname.startsWith('/configurador/tributacao')) return 'fiscal'
  if (pathname.startsWith('/configurador/empresa')) return 'configurador'
  if (pathname.startsWith('/configurador/integracao')) return 'configurador'
  if (pathname.startsWith('/configurador/centros-distribuicao')) return 'wms'
  if (pathname.startsWith('/configurador/depositos')) return 'wms'
  if (pathname.startsWith('/configurador/zonas')) return 'wms'
  if (pathname.startsWith('/configurador/enderecos')) return 'wms'
  if (pathname.startsWith('/configurador/estruturas')) return 'wms'
  if (pathname.startsWith('/configurador/docas')) return 'wms'
  if (pathname.startsWith('/configurador/equipamentos')) return 'wms'
  if (pathname.startsWith('/configurador/funcionarios')) return 'wms'
  if (pathname.startsWith('/configurador/funcoes')) return 'wms'
  if (pathname.startsWith('/configurador/parametros')) return 'wms'
  if (pathname.startsWith('/configurador/rotas')) return 'wms'
  if (pathname.startsWith('/configurador/tipo-carga')) return 'wms'
  if (pathname.startsWith('/configurador/tipo-carroceria')) return 'wms'
  if (pathname.startsWith('/configurador/veiculos')) return 'wms'
  if (pathname.startsWith('/configurador/forma-armazenagem')) return 'wms'
  if (pathname.startsWith('/configurador/ambiente-armazenagem')) return 'wms'
  if (pathname.startsWith('/configurador/hierarquia')) return 'wms'
  if (pathname.startsWith('/configurador')) return 'configurador'
  // Nota: /configurador/hierarquia já cobre hierarquia-relatorio e hierarquia-migracao (startsWith).
  if (pathname.startsWith('/wms') || pathname.startsWith('/recebimento') || pathname.startsWith('/expedicao') || pathname.startsWith('/picking') || pathname.startsWith('/movimentacao') || pathname.startsWith('/inventario') || pathname.startsWith('/estoque') || pathname.startsWith('/almoxarifado') || pathname.startsWith('/gestao')) return 'wms'
  return null
}

function NavLink({ item, pathname, collapsed }: { item: NavItem; pathname: string; collapsed?: boolean }) {
  const isActive = pathname === item.href || pathname.startsWith(item.href + '/')

  const className = `flex items-center rounded-md transition-colors text-sm ${
    collapsed ? 'justify-center w-11 h-11 mx-auto' : 'gap-3 px-3 py-2'
  } ${
    isActive
      ? 'bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-medium'
      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 hover:text-gray-800 dark:hover:text-white'
  }`

  const content = (
    <>
      <item.icon size={collapsed ? 20 : 16} stroke={1.5} />
      {!collapsed && <Text size="sm">{item.label}</Text>}
    </>
  )

  const button = item.abrirEmAbaUnica ? (
    <UnstyledButton onClick={() => abrirOuFocarAba(item.href, item.href)} className={className}>
      {content}
    </UnstyledButton>
  ) : (
    <UnstyledButton
      component={Link}
      href={item.href}
      className={className}
      // Guarda de navegação: se a página atual tiver uma operação em
      // andamento (ex.: conferência de entrada iniciada), pede confirmação
      // antes de deixar o clique no menu lateral navegar para outra tela.
      onClick={(e) => { if (!confirmarNavegacaoOuBloquear()) e.preventDefault() }}
    >
      {content}
    </UnstyledButton>
  )

  if (!collapsed) return button

  return (
    <Tooltip label={item.label} position="right" withArrow>
      {button}
    </Tooltip>
  )
}

function NavGroupComponent({ group, pathname, collapsed }: { group: NavGroup; pathname: string; collapsed?: boolean }) {
  const hasActiveChild = group.items.some(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/'),
  )
  const [opened, setOpened] = useState(hasActiveChild)

  // Menu recolhido: sem espaço para expandir a lista inline — cada grupo
  // ("Cadastros" etc.) vira um flyout (Menu do Mantine) que abre para a
  // direita ao clicar no ícone, mantendo os subitens acessíveis.
  if (collapsed) {
    return (
      <Menu position="right-start" withArrow shadow="md" trigger="click-hover">
        <Menu.Target>
          <UnstyledButton
            className={`flex items-center justify-center w-11 h-11 mx-auto rounded-md transition-colors ${
              hasActiveChild
                ? 'bg-teal-50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300'
                : 'text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 hover:text-gray-700 dark:hover:text-white'
            }`}
          >
            <Tooltip label={group.label} position="right" withArrow>
              <group.icon size={20} stroke={1.5} />
            </Tooltip>
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>{group.label}</Menu.Label>
          {group.items.map((item) => (
            <Menu.Item
              key={item.href}
              component={Link}
              href={item.href}
              leftSection={<item.icon size={14} stroke={1.5} />}
              onClick={(e) => { if (!confirmarNavegacaoOuBloquear()) e.preventDefault() }}
            >
              {item.label}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
    )
  }

  return (
    <div>
      <UnstyledButton
        onClick={() => setOpened(!opened)}
        className={`flex items-center justify-between w-full px-3 py-2 rounded-md transition-colors text-sm ${
          hasActiveChild
            ? 'text-teal-700 dark:text-teal-300 font-medium'
            : 'text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 hover:text-gray-700 dark:hover:text-white'
        }`}
      >
        <div className="flex items-center gap-3">
          <group.icon size={16} stroke={1.5} />
          <Text size="sm" fw={500}>{group.label}</Text>
        </div>
        {opened ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
      </UnstyledButton>
      <Collapse in={opened}>
        <Stack gap={1} className="pl-4 mt-1">
          {group.items.map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} />
          ))}
        </Stack>
      </Collapse>
    </div>
  )
}

/**
 * Monta as `entries` do módulo atual aplicando as mesmas regras de negócio
 * (link Kardex condicional no WMS, filtro de permissões do PCP, restrição de
 * perfil no Portal Representante). Extraído para ser reutilizado tanto pela
 * sidebar fixa do desktop (`ModuleSidebar`) quanto pelo drawer mobile
 * (`MobileModuleDrawer`) — as duas telas precisam exatamente da mesma lista.
 *
 * Retorna `null` em `moduleConfig` quando não há módulo detectado ou o
 * usuário não tem permissão de ver o módulo (mesma semântica do `return null`
 * anterior do componente).
 */
function useModuleEntries(pathname: string): { moduleName: string | null; moduleConfig: ModuleConfig | null; entries: MenuEntry[] } {
  const { usaWms } = useEmpresaAtual()
  const [acessoMenusPcp, setAcessoMenusPcp] = useState<Record<string, { habilitado: boolean }> | null>(null)
  // Menus do WMS desabilitados pela empresa (spec wms-configurar-menus).
  const [menusDesabilitadosWms, setMenusDesabilitadosWms] = useState<string[]>([])
  // Telas do Gerencial liberadas para o usuário (spec gerencial-executivo). null = ainda carregando.
  const [telasGerencial, setTelasGerencial] = useState<{ telas: string[]; admin: boolean } | null>(null)
  const ehRotaGerencial = pathname === '/gerencial' || pathname.startsWith('/gerencial/')

  useEffect(() => {
    if (typeof window === 'undefined' || !ehRotaGerencial || telasGerencial) return
    import('@/lib/api').then(({ api }) => {
      api.get('/gerencial/permissoes/minhas').then((res) => {
        setTelasGerencial({ telas: res.data?.telas ?? [], admin: !!res.data?.admin })
      }).catch(() => setTelasGerencial({ telas: [], admin: false }))
    })
  }, [ehRotaGerencial, telasGerencial])

  // Carregar permissões de acesso a menus do PCP (uma vez)
  useEffect(() => {
    if (typeof window === 'undefined') return
    import('@/lib/api').then(({ api }) => {
      api.get('/pcp/permissoes/minha').then((res) => {
        if (res.data?.acessoMenus) setAcessoMenusPcp(res.data.acessoMenus)
      }).catch(() => {})
    })
  }, [])

  // Carregar configuração de menus do WMS (uma vez). Fail-open: em erro, mantém
  // a lista vazia (menu completo) — nunca deixa o usuário sem navegação.
  useEffect(() => {
    if (typeof window === 'undefined') return
    import('@/lib/api').then(({ api }) => {
      api.get('/wms/config-menus').then((res) => {
        if (Array.isArray(res.data?.menusDesabilitados)) setMenusDesabilitadosWms(res.data.menusDesabilitados)
      }).catch(() => {})
    })
  }, [])

  const moduleName = detectModule(pathname)
  if (!moduleName) return { moduleName: null, moduleConfig: null, entries: [] }

  const moduleConfig = MODULE_MENUS[moduleName]
  if (!moduleConfig) return { moduleName, moduleConfig: null, entries: [] }

  // Portal Representante: restrito a ADMIN e SUPER_ADMIN
  if (moduleName === 'portal-representante') {
    const perfil = getUserPerfil()
    if (!perfil || !['ADMIN', 'SUPER_ADMIN'].includes(perfil)) {
      return { moduleName, moduleConfig: null, entries: [] }
    }
  }

  // Requirements 9.1, 9.2 — o link para a Tela_Kardex só aparece no grupo "Estoque" do
  // módulo WMS quando a empresa autenticada não usa WMS (deveExibirLinkKardex).
  let entries: MenuEntry[] = moduleName === 'wms'
    ? moduleConfig.entries.map((entry): MenuEntry => {
      if (isGroup(entry) && entry.label === 'Estoque' && deveExibirLinkKardex(usaWms)) {
        const group: NavGroup = {
          ...entry,
          items: [...entry.items, { icon: IconHistory, label: 'Kardex', href: '/estoque/kardex' }],
        }
        return group
      }
      return entry
    })
    : moduleConfig.entries

  // WMS: ocultar itens/grupos desabilitados pela empresa (spec wms-configurar-menus).
  // Filtragem pura testável; item protegido (Configuração de Menus) nunca é removido.
  if (moduleName === 'wms' && menusDesabilitadosWms.length > 0) {
    entries = filtrarEntriesWms(entries, menusDesabilitadosWms)
  }

  // Filtrar menus do PCP com base nas permissões de acesso configuradas pelo admin
  if (moduleName === 'pcp' && acessoMenusPcp) {
    // Map href suffix → menu ID usado na tela de Acesso
    const hrefToMenuId: Record<string, string> = {
      '/pcp/dashboard': 'dashboard',
      '/pcp/pedidos-andamento': 'pedidos-andamento',
      '/pcp/ordens-producao': 'ordens-producao',
      '/pcp/importar-op': 'importar-op',
      '/pcp/de-para': 'de-para',
      '/pcp/kanban': 'kanban',
      '/pcp/programacao': 'programacao',
      '/pcp/visao-geral-programacao': 'visao-geral-programacao',
      '/pcp/timeline': 'timeline',
      '/pcp/gantt': 'gantt',
      '/pcp/quadro-producao': 'quadro-producao',
      '/pcp/painel-producao': 'painel-producao',
      '/pcp/apontamentos': 'apontamentos',
      '/pcp/liberacoes': 'liberacoes',
      '/pcp/conversao': 'conversao',
      '/pcp/configuracao': 'configuracao',
      '/pcp/logs': 'logs',
    }
    entries = entries.filter((entry) => {
      if (isGroup(entry)) {
        // Grupos (Cadastros, Permissões): verificar pelo label
        const menuId = entry.label === 'Cadastros' ? 'cadastros' : entry.label === 'Permissões' ? 'permissoes' : null
        if (menuId && acessoMenusPcp[menuId]?.habilitado === false) return false
        return true
      }
      const menuId = hrefToMenuId[entry.href]
      if (menuId && acessoMenusPcp[menuId]?.habilitado === false) return false
      return true
    })
  }

  // Gerencial: só as telas liberadas; Permissões só para admin. Enquanto carrega, mostra só os links do PCP.
  if (moduleName === 'gerencial') {
    entries = filtrarEntriesGerencial(entries, telasGerencial)
  }

  return { moduleName, moduleConfig, entries }
}

/** Href da tela do Gerencial → id da tela no backend (gerencial-acesso.service). */
const TELA_POR_HREF_GERENCIAL: Record<string, string> = {
  '/gerencial': 'executiva',
  '/gerencial/comercial': 'comercial',
  '/gerencial/rentabilidade': 'rentabilidade',
  '/gerencial/producao-orcado': 'producao-orcado',
  '/gerencial/producao': 'producao',
  '/gerencial/financeiro': 'financeiro',
  '/gerencial/alertas': 'alertas',
  '/gerencial/metas': 'metas',
}

function filtrarEntriesGerencial(entries: MenuEntry[], acesso: { telas: string[]; admin: boolean } | null): MenuEntry[] {
  return entries.filter((entry) => {
    if (isGroup(entry)) return true
    if (entry.href === '/gerencial/permissoes') return !!acesso?.admin
    const tela = TELA_POR_HREF_GERENCIAL[entry.href]
    if (!tela) return true
    return !!acesso && acesso.telas.includes(tela)
  })
}

/**
 * Drawer do menu do módulo para telas pequenas (mobile/tablet). Renderiza as
 * MESMAS entries da sidebar de desktop (via `useModuleEntries`), aberto pelo
 * botão hambúrguer do `Header`. Sem `hidden md:...`: fica sempre disponível,
 * mas só é acionado pelo botão que por sua vez é `md:hidden`.
 */
export function MobileModuleDrawer() {
  const pathname = usePathname()
  const router = useRouter()
  const { opened, close } = useMobileMenuStore()
  const { moduleConfig, entries } = useModuleEntries(pathname)

  // Fecha o drawer sempre que a rota muda (ex.: após clicar num item)
  useEffect(() => {
    close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  if (!moduleConfig) return null

  return (
    <Drawer
      opened={opened}
      onClose={close}
      size={280}
      padding={0}
      withCloseButton={false}
      className="md:hidden"
      title={
        <UnstyledButton
          onClick={() => { if (confirmarNavegacaoOuBloquear()) { close(); voltarParaModulos(router) } }}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-700 transition-colors px-2"
        >
          <IconArrowLeft size={18} />
          <Text size="sm" fw={700} c="primary" tt="uppercase">{moduleConfig.title}</Text>
        </UnstyledButton>
      }
    >
      <Divider mb="xs" />
      <Stack gap={2} className="px-2 pb-4">
        {entries.map((entry) =>
          isGroup(entry) ? (
            <NavGroupComponent key={entry.label} group={entry} pathname={pathname} />
          ) : (
            <NavLink key={entry.href} item={entry} pathname={pathname} />
          ),
        )}
      </Stack>
    </Drawer>
  )
}

export default function ModuleSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { collapsed, toggle } = useModuleSidebarCollapsed()
  const { moduleConfig, entries } = useModuleEntries(pathname)

  if (!moduleConfig) return null

  return (
    <nav
      className={`hidden md:flex fixed left-0 top-0 h-screen bg-white dark:bg-[#1a1b1e] border-r border-gray-200 dark:border-gray-800 flex-col py-4 z-50 overflow-y-auto transition-[width] duration-150 ${
        collapsed ? 'w-[64px]' : 'w-[220px]'
      }`}
    >
      {collapsed ? (
        <Tooltip label="Módulos" position="right" withArrow>
          <UnstyledButton
            onClick={() => { if (confirmarNavegacaoOuBloquear()) voltarParaModulos(router) }}
            className="flex items-center justify-center w-11 h-11 mx-auto mb-2 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 hover:text-gray-700 dark:hover:text-white transition-colors rounded-md"
          >
            <IconArrowLeft size={18} />
          </UnstyledButton>
        </Tooltip>
      ) : (
        <UnstyledButton
          onClick={() => { if (confirmarNavegacaoOuBloquear()) voltarParaModulos(router) }}
          className="flex items-center gap-2 px-4 py-2 mb-2 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/10 hover:text-gray-700 dark:hover:text-white transition-colors"
        >
          <IconArrowLeft size={18} />
          <Text size="sm">Módulos</Text>
        </UnstyledButton>
      )}

      <Divider mb="sm" />

      {!collapsed && (
        <Text size="xs" fw={700} c="primary" className="px-4 mb-3" tt="uppercase">
          {moduleConfig.title}
        </Text>
      )}

      <Stack gap={2} className="flex-1 px-2">
        {entries.map((entry, idx) =>
          isGroup(entry) ? (
            <NavGroupComponent key={entry.label} group={entry} pathname={pathname} collapsed={collapsed} />
          ) : (
            <NavLink key={entry.href} item={entry} pathname={pathname} collapsed={collapsed} />
          ),
        )}
      </Stack>

      <Divider mt="sm" />

      <Tooltip label={collapsed ? 'Expandir menu' : 'Recolher menu'} position="right" withArrow>
        <ActionIcon
          onClick={toggle}
          variant="subtle"
          color="gray"
          size="lg"
          className={collapsed ? 'mx-auto mt-2' : 'ml-auto mr-2 mt-2'}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {collapsed ? <IconChevronRight size={18} /> : <IconChevronLeft size={18} />}
        </ActionIcon>
      </Tooltip>
    </nav>
  )
}
