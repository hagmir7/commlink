import DocumentsVent from './DocumentsVent'
import { PURCHASE_DOCUMENT_TYPES } from '../constants/documentTypes'

export default function DocumentsAchat() {
  return <DocumentsVent key="purchases" documentTypes={PURCHASE_DOCUMENT_TYPES} />
}
