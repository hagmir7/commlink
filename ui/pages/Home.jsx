import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { message } from 'antd'
import {
  ArrowRightOutlined,
  FileAddOutlined,
  HomeOutlined,
  InboxOutlined,
  PrinterOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  SolutionOutlined,
  TeamOutlined,
  WalletOutlined
} from '@ant-design/icons'
import SelectDocumentTypeModal from '../components/NewDocumentModal'
import { DOCUMENT_TYPES, PURCHASE_DOCUMENT_TYPES } from '../constants/documentTypes'
import appIcon from '../../resources/icon.png'
import '@fontsource-variable/manrope'

const navItemClassName =
  'relative mb-1! flex min-h-10 w-full items-center gap-3 rounded-md border-0 bg-transparent px-3 py-2.5 text-left text-inherit enabled:cursor-pointer enabled:hover:bg-[#ffffff9e] max-[900px]:justify-center [&>.anticon]:text-[17px]'

const navLabelClassName = 'font-semibold! max-[900px]:hidden'

const sections = [
  {
    id: 'ventes',
    title: 'Gestion des ventes',
    icon: ShopOutlined,
    iconClassName: 'bg-[#eaf3ee] text-[#2e8058]',
    path: '/documents-vente',
    actions: [
      { label: 'Saisir un document de vente', icon: FileAddOutlined, action: 'sale' },
      { label: 'Liste des clients', icon: TeamOutlined, path: '/clients' },
      { label: 'Saisir un règlement client', icon: WalletOutlined },
      { label: 'Gestion des comptes clients', icon: SolutionOutlined }
    ]
  },
  {
    id: 'achats',
    title: 'Gestion des achats',
    icon: ShoppingCartOutlined,
    iconClassName: 'bg-[#eaf0fa] text-[#4977b1]',
    path: '/documents-achat',
    actions: [
      { label: 'Liste des fournisseurs', icon: TeamOutlined },
      { label: 'Saisir un document d’achat', icon: FileAddOutlined, action: 'purchase' },
      { label: 'Saisir un règlement fournisseur', icon: WalletOutlined },
      { label: 'Gestion des comptes fournisseurs', icon: SolutionOutlined }
    ]
  },
  {
    id: 'stocks',
    title: 'Gestion des stocks',
    icon: InboxOutlined,
    iconClassName: 'bg-[#f6efe3] text-[#a77b37]',
    actions: [
      { label: 'Liste des articles', icon: InboxOutlined, path: '/articles' },
      { label: 'Saisir un document de stock', icon: FileAddOutlined },
      { label: 'Gestion des comptes articles', icon: SolutionOutlined },
      { label: 'Livre d’inventaire', icon: PrinterOutlined }
    ]
  }
]

export default function Home() {
  const navigate = useNavigate()
  const [documentKind, setDocumentKind] = useState(null)
  const [openingPath, setOpeningPath] = useState(null)
  const [messageApi, contextHolder] = message.useMessage()

  const openAction = async (action) => {
    if (action.action) {
      setDocumentKind(action.action)
      return
    }

    setOpeningPath(action.path)
    try {
      if (window.api?.openShow) {
        await window.api.openShow({ url: action.path, width: 1400, height: 800 })
      } else {
        navigate(action.path)
      }
    } catch {
      messageApi.error('Impossible d’ouvrir cette fenêtre. Veuillez réessayer.')
    } finally {
      setOpeningPath(null)
    }
  }

  return (
    <main className="flex h-screen overflow-hidden bg-[linear-gradient(145deg,#e8efec,#eef0f4_65%)] [font-family:'Manrope_Variable','Inter','Segoe_UI',sans-serif] text-[13px] text-[#202320] [&_button]:[font-family:inherit] [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-offset-2 [&_button]:focus-visible:outline-[#28744f]">
      {contextHolder}
      <aside className="flex flex-[0_0_224px] flex-col px-3 pt-6 pb-4 max-[900px]:flex-[0_0_64px] max-[900px]:px-2 max-[900px]:pb-3">
        <div className="flex items-center gap-2.5 px-3 pb-[30px] text-[17px] max-[900px]:justify-center max-[900px]:px-0">
          <img src={appIcon} alt="" width={32} height={32} className="object-contain" />
          <span className="font-semibold! max-[900px]:hidden">Comlink</span>
        </div>
        <nav aria-label="Navigation principale">
          <div
            className={`${navItemClassName} aria-[current=page]:bg-[#ffffff9e] before:absolute before:inset-y-3 before:left-0 before:w-[3px] before:rounded-[3px] before:bg-[#28744f] before:content-['']`}
            aria-current="page"
            title="Accueil"
          >
            <HomeOutlined /> <span className={navLabelClassName}>Accueil</span>
          </div>
          <div className="px-3 pt-6 pb-2.5 text-[10px] tracking-[0.8px] text-[#646e68] max-[900px]:hidden">
            GESTION
          </div>
          <button
            type="button"
            className={navItemClassName}
            title="Documents des ventes"
            onClick={() => navigate('/documents-vente')}
          >
            <ShopOutlined /> <span className={navLabelClassName}>Documents des ventes</span>
          </button>
          <button
            type="button"
            className={navItemClassName}
            title="Documents des achats"
            onClick={() => navigate('/documents-achat')}
          >
            <ShoppingCartOutlined /> <span className={navLabelClassName}>Documents des achats</span>
          </button>
          <button
            type="button"
            className={navItemClassName}
            title="Liste des articles"
            disabled={openingPath !== null}
            onClick={() => openAction({ path: '/articles' })}
          >
            <InboxOutlined /> <span className={navLabelClassName}>Articles</span>
          </button>
          <button
            type="button"
            className={navItemClassName}
            title="Liste des clients"
            disabled={openingPath !== null}
            onClick={() => openAction({ path: '/clients' })}
          >
            <TeamOutlined /> <span className={navLabelClassName}>Clients</span>
          </button>
        </nav>
        <div className="mt-auto! px-3 pt-6 text-[11px] text-[#646e68] max-[900px]:hidden">
          Gestion commerciale
        </div>
      </aside>

      <div className="mt-2! min-w-0 flex-1 overflow-y-auto rounded-tl-[10px] border border-r-0 border-b-0 border-[#ffffffcf] bg-[#f9fafbd9]">
        <div className="max-w-[1320px] px-8 pt-7 pb-9 max-[900px]:p-6 max-[560px]:px-3.5 max-[560px]:py-5">
          <header className="mb-[30px]!">
            <h1 className="m-0 mb-1.5! text-[27px] font-bold! tracking-[-0.5px]">Accueil</h1>
            <p className="m-0 text-[13px] text-[#69716c]">Vos raccourcis de gestion</p>
          </header>
          {sections.map((section) => (
            <section key={section.id} className="mb-[26px]!" aria-labelledby={`home-${section.id}`}>
              <div className="mb-2.5! flex flex-wrap items-center justify-between gap-2">
                <h2 id={`home-${section.id}`} className="m-0 text-sm font-semibold!">
                  {section.title}
                </h2>
                {section.path && (
                  <button
                    type="button"
                    onClick={() => navigate(section.path)}
                    className="flex cursor-pointer items-center gap-2 rounded border-0 bg-transparent px-2 py-[5px] text-xs text-[#286c4a] hover:bg-[#e9efec]"
                  >
                    Tous les documents <ArrowRightOutlined />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 min-[1320px]:grid-cols-4 max-[560px]:grid-cols-1">
                {section.actions.map((action) => {
                  const available = Boolean(action.path || action.action)
                  return (
                    <button
                      key={action.label}
                      type="button"
                      disabled={!available || openingPath !== null}
                      onClick={() => openAction(action)}
                      aria-busy={openingPath === action.path && openingPath !== null}
                      className={`flex min-h-[92px] items-center gap-3.5 rounded-lg border border-[#e3e7e5] p-[18px] text-left transition-colors duration-[120ms] motion-reduce:transition-none ${
                        available
                          ? 'cursor-pointer bg-white shadow-[0_1px_2px_#142e2010] enabled:hover:border-[#c8d8cf] enabled:hover:bg-[#f6faf7] enabled:active:bg-[#edf3ef]'
                          : 'cursor-not-allowed bg-[#ffffff80] shadow-none'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-10 flex-[0_0_40px] items-center justify-center rounded-[10px] text-[23px] ${available ? section.iconClassName : 'bg-[#edf0ee] text-[#8c9991]'}`}
                      >
                        <action.icon />
                      </span>
                      <span className="flex flex-col gap-1">
                        <span
                          className={`text-[13px] leading-[18px] font-semibold! ${available ? 'text-[#242a27]' : 'text-[#6d756f]'}`}
                        >
                          {action.label}
                        </span>
                        {!available && <span className="text-[11px] text-[#7a827d]">À venir</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {documentKind && (
        <SelectDocumentTypeModal
          key={documentKind}
          open
          onCancel={() => setDocumentKind(null)}
          documentTypes={documentKind === 'purchase' ? PURCHASE_DOCUMENT_TYPES : DOCUMENT_TYPES}
        />
      )}
    </main>
  )
}
