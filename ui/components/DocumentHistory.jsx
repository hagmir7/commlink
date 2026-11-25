/* eslint-disable react/prop-types */
import { useEffect, useId, useMemo, useState, useSyncExternalStore } from 'react'
import { Alert, Button, Empty, Spin, Table } from 'antd'
import DesktopWindow from './ui/DesktopWindow'
import { getCompany, restoreApiSession } from '../utils/api'
import { getDocumentHistory, getHistoryDocument } from '../api/documentHistory'
import { historyAmount, historyDate, historyError, layoutHistory } from '../utils/documentHistory'

function subscribeCompany(listener) {
  const storage = (event) => {
    if (['company', 'user', 'authToken', null].includes(event.key)) listener()
  }
  window.addEventListener('storage', storage)
  window.addEventListener('company-changed', listener)
  window.addEventListener('focus', listener)
  return () => {
    window.removeEventListener('storage', storage)
    window.removeEventListener('company-changed', listener)
    window.removeEventListener('focus', listener)
  }
}

function HistoryGraph({ graph, selected, onSelect, onOpen }) {
  const layout = useMemo(() => layoutHistory(graph.nodes, graph.links), [graph])
  const marker = useId().replace(/:/g, '')
  const positions = new Map(layout.nodes.map((node) => [node.id, node]))
  return (
    <div
      className="max-h-[52vh] min-h-[280px] overflow-auto bg-[#fbfdfc]"
      aria-label="Graphe de transformation des documents"
    >
      <svg width={layout.width} height={layout.height}>
        <defs>
          <marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6" fill="#8c9690" />
          </marker>
        </defs>
        {layout.links.map((link, index) => {
          const source = positions.get(link.source),
            target = positions.get(link.target)
          return (
            <line
              key={index}
              x1={source.x + 120}
              y1={source.y + 65}
              x2={target.x - 8}
              y2={target.y + 65}
              stroke="#8c9690"
              strokeWidth="1"
              markerEnd={`url(#${marker})`}
            />
          )
        })}
        {layout.nodes.map((node) => (
          <g
            key={node.id}
            transform={`translate(${node.x},${node.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${node.libelle || node.code} ${node.piece}, ${historyDate(node.date)}${node.exists ? '' : ', traces conservées'}`}
            aria-pressed={selected?.id === node.id}
            className="cursor-pointer outline-none focus:[&>path]:stroke-blue-600"
            onClick={() => onSelect(node)}
            onDoubleClick={() => onOpen(node)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onOpen(node)
              }
              if (event.key === ' ') {
                event.preventDefault()
                onSelect(node)
              }
            }}
          >
            <title>
              {node.libelle} — {node.piece}
              {node.exists ? '' : ' — En-tête absent, traces conservées'}
            </title>
            <path
              d="M8 18 H84 L112 46 V128 H8 Z"
              fill="#edf0ed"
              stroke={selected?.id === node.id ? '#527f70' : '#c6cdc9'}
              strokeWidth={selected?.id === node.id ? 3 : 1}
              style={{ filter: 'drop-shadow(1px 3px 3px #0003)' }}
            />
            <path d="M84 18 V46 H112" fill="white" stroke="#c6cdc9" />
            <circle
              cx="24"
              cy="24"
              r="24"
              fill={selected?.id === node.id ? '#527f70' : '#a8c2b5'}
            />
            <text x="24" y="32" textAnchor="middle" fill="white" fontSize="24">
              {node.code}
            </text>
            <text x="60" y="105" textAnchor="middle" fontSize="11" fill="#263b34">
              {node.piece}
            </text>
            <text x="60" y="121" textAnchor="middle" fontSize="11" fill="#52635b">
              {historyDate(node.date)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function HistoryDetails({ node, company, onClose }) {
  const [state, setState] = useState({ loading: true })
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getHistoryDocument(node, company, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ data })
      },
      (error) => {
        if (!controller.signal.aborted) setState({ error: historyError(error) })
      }
    )
    return () => controller.abort()
  }, [node, company, reload])
  const columns = [
    ['articleRef', 'Référence'],
    ['designation', 'Désignation'],
    ['quantite', 'Quantité'],
    ['quantiteTrace', 'Qté trace'],
    ['conditionnement', 'Conditionnement'],
    ['prixUnitaire', 'P.U.'],
    ['montantHT', 'Montant HT'],
    ['montantTTC', 'Montant TTC'],
    ['pieceTrace', 'Pièce']
  ].map(([key, title]) => ({
    key,
    dataIndex: key,
    title,
    render: ['prixUnitaire', 'montantHT', 'montantTTC'].includes(key)
      ? historyAmount
      : (value) => value ?? '—'
  }))
  return (
    <DesktopWindow
      open
      onClose={onClose}
      title={`${node.libelle || node.code} : ${node.piece} — Consultation`}
      width={1100}
      zIndex={1200}
    >
      <div className="space-y-3 p-3">
        {state.loading ? (
          <div className="p-8 text-center">
            <Spin />
          </div>
        ) : state.error ? (
          <Alert
            type="error"
            showIcon
            title={state.error}
            action={
              <Button
                onClick={() => {
                  setState({ loading: true })
                  setReload((value) => value + 1)
                }}
              >
                Réessayer
              </Button>
            }
          />
        ) : (
          <>
            <Table
              size="small"
              bordered
              className="[&_.ant-table-thead>tr>th]:!px-2 [&_.ant-table-thead>tr>th]:!py-1 [&_.ant-table-thead>tr>th]:!text-xs [&_.ant-table-thead>tr>th]:!leading-tight"
              pagination={false}
              scroll={{ x: 'max-content', y: 320 }}
              columns={columns}
              dataSource={state.data.lignes.map((line, index) => ({ ...line, key: index }))}
            />
          </>
        )}

        {state.data && !state.loading && !state.error && (
          <div className="py-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm dark:border-gray-700 dark:bg-gray-800/50 mt-3">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-gray-500">Date</span>
                <span className="font-black text-gray-900 text-md">
                  {historyDate(state?.data?.date)}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs text-gray-500 dark:text-gray-400">Total HT</span>
                <span className="font-black text-gray-90 text-md">
                  {historyAmount(state.data.totalHT)}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-xs text-gray-500 ">Total TTC</span>
                <span className="font-black text-primary-600 text-md">
                  {historyAmount(state.data.totalTTC)}
                </span>
              </div>
            </div>
          </div>
        )}
        <div className="flex justify-end pt-3">
          <Button size="small" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </div>
    </DesktopWindow>
  )
}

function HistoryContent({ type, piece, company, onClose }) {
  const [state, setState] = useState({ loading: true })
  const [selected, setSelected] = useState(null)
  const [details, setDetails] = useState(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getDocumentHistory(type, piece, company, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return
        setState({ data })
        setSelected(data.nodes.find((node) => node.isCurrent) || null)
      },
      (error) => {
        if (!controller.signal.aborted) setState({ error: historyError(error) })
      }
    )
    return () => controller.abort()
  }, [type, piece, company, reload])
  return (
    <>
      {state.loading ? (
        <div className="p-12 text-center">
          <Spin />
        </div>
      ) : state.error ? (
        <div className="p-3">
          <Alert type="error" showIcon title={state.error} />
        </div>
      ) : !state.data.nodes.length ? (
        <Empty description="Aucun historique disponible." />
      ) : (
        <HistoryGraph
          graph={state.data}
          selected={selected}
          onSelect={setSelected}
          onOpen={(node) => {
            setSelected(node)
            setDetails(node)
          }}
        />
      )}
      <footer className="flex items-center justify-end gap-2 border-t border-gray-300 bg-gray-50 p-2">
        <Button
          size="small"
          disabled={state.loading}
          onClick={() => {
            setDetails(null)
            setSelected(null)
            setState({ loading: true })
            setReload((value) => value + 1)
          }}
        >
          Actualiser
        </Button>
        <Button
          size="small"
          type="primary"
          disabled={!selected || state.loading || !!state.error}
          onClick={() => setDetails(selected)}
        >
          Consulter
        </Button>
        <Button size="small" onClick={onClose}>
          Fermer
        </Button>
      </footer>
      {details && (
        <HistoryDetails
          key={details.id}
          node={details}
          company={company}
          onClose={() => setDetails(null)}
        />
      )}
    </>
  )
}

export default function DocumentHistory({ open, onClose, documentType, piece }) {
  const company = useSyncExternalStore(subscribeCompany, getCompany, getCompany)
  useEffect(() => {
    if (open) void restoreApiSession()
  }, [open])
  return (
    <DesktopWindow
      open={open}
      onClose={onClose}
      title={`Historique : ${piece || ''}${company ? ` — ${company}` : ''}`}
      width={1100}
    >
      {open &&
        (company && piece && documentType ? (
          <HistoryContent
            key={`${company}:${documentType}:${piece}`}
            type={documentType}
            piece={piece}
            company={company}
            onClose={onClose}
          />
        ) : (
          <div className="p-3">
            <Alert type="info" title="Sélectionnez un document et une société." />
          </div>
        ))}
    </DesktopWindow>
  )
}
