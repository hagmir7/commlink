/* eslint-disable react/prop-types */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  Alert,
  AutoComplete,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Spin,
  message
} from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { api, getCompany } from '../utils/api'
import DesktopWindow from './ui/DesktopWindow'
import {
  canEditFreeField,
  documentFreeFieldChanges,
  documentFreeFieldsUrl,
  freeFieldOptions,
  readDocumentFreeFields,
  validFreeFieldValue
} from '../utils/documentFreeFields'

const errorText = (err) =>
  err?.response?.data?.message || err?.message || 'Impossible de charger les informations libres.'

function subscribeCompany(listener) {
  window.addEventListener('storage', listener)
  window.addEventListener('company-changed', listener)
  window.addEventListener('focus', listener)
  return () => {
    window.removeEventListener('storage', listener)
    window.removeEventListener('company-changed', listener)
    window.removeEventListener('focus', listener)
  }
}

function FieldInput({ field, value, onChange, disabled, id }) {
  const common = { id, size: 'small', disabled, className: 'w-full' }
  switch (field.type) {
    case 'number':
    case 'amount':
      return (
        <InputNumber
          {...common}
          style={{ width: '100%' }}
          decimalSeparator=","
          value={value === 0 ? null : (value ?? null)}
          onChange={onChange}
        />
      )
    case 'date': {
      // Read calendar dates without converting the API's timezone suffix.
      const date = typeof value === 'string' ? dayjs(value.slice(0, 10)) : null
      return (
        <DatePicker
          {...common}
          format="DD/MM/YYYY"
          value={date?.isValid() && date.year() >= 1900 ? date : null}
          onChange={(next) => onChange(next ? next.format('YYYY-MM-DD') : null)}
        />
      )
    }
    case 'table':
      return (
        <AutoComplete
          {...common}
          allowClear
          placeholder="Sélectionner ou saisir"
          value={value == null ? '' : String(value)}
          options={freeFieldOptions(field).map((option) => ({
            ...option,
            value: String(option.value),
            originalValue: option.value
          }))}
          filterOption={(input, option) =>
            String(option.label).toLocaleLowerCase('fr').includes(input.toLocaleLowerCase('fr'))
          }
          onChange={(next) => onChange(next ?? '')}
          onSelect={(_next, option) => onChange(option.originalValue)}
        />
      )
    default:
      return (
        <Input
          {...common}
          maxLength={field.size || undefined}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
        />
      )
  }
}

function DocumentFreeFieldsEditor({ onClose, docType, docNumber }) {
  const [fields, setFields] = useState([])
  const [values, setValues] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)
  const saveRequest = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    const fetchInfo = async () => {
      try {
        const { data } = await api.get(documentFreeFieldsUrl(docType, docNumber), {
          signal: controller.signal
        })
        if (controller.signal.aborted) return
        const list = readDocumentFreeFields(data)
        setFields(list)
        setValues(Object.fromEntries(list.map((field) => [field.name, field.value])))
      } catch (err) {
        if (!controller.signal.aborted) setError(errorText(err))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    fetchInfo()
    return () => controller.abort()
  }, [docType, docNumber, reload])

  useEffect(() => () => saveRequest.current?.abort(), [])

  const refresh = () => {
    setLoading(true)
    setError(null)
    setReload((previous) => previous + 1)
  }

  const changes = documentFreeFieldChanges(fields, values)
  const dirty = Object.keys(changes).length > 0
  const invalid = fields.some(
    (field) =>
      Object.hasOwn(changes, field.name) && !validFreeFieldValue(field, changes[field.name])
  )

  const handleSave = async () => {
    if (!dirty || invalid || saveRequest.current || loading) return
    const controller = new AbortController()
    saveRequest.current = controller
    setSaving(true)
    try {
      const { data } = await api.patch(documentFreeFieldsUrl(docType, docNumber), changes, {
        signal: controller.signal
      })
      if (controller.signal.aborted) return
      if (data?.success === false) {
        message.error(data.message || 'Échec de l’enregistrement des informations libres.')
        if (data.reloadRequired === true) refresh()
        return
      }
      // Commit the successful PATCH before reloading, even if the GET later fails.
      setFields((previous) =>
        previous.map((field) =>
          Object.hasOwn(changes, field.name) ? { ...field, value: changes[field.name] } : field
        )
      )
      message.success('Informations enregistrées')
      refresh()
    } catch (err) {
      if (!controller.signal.aborted) {
        message.error(errorText(err))
        if (err?.response?.data?.reloadRequired === true) refresh()
      }
    } finally {
      if (!controller.signal.aborted) {
        saveRequest.current = null
        setSaving(false)
      }
    }
  }

  return (
    <DesktopWindow
      open
      onClose={onClose}
      canClose={!saving}
      width={520}
      title={`Informations libres — ${docNumber}`}
    >
      <div className="flex max-h-[65vh] flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex justify-center py-10">
              <Spin />
            </div>
          ) : error ? (
            <Alert
              type="error"
              showIcon
              title={error}
              action={
                <Button size="small" icon={<ReloadOutlined />} onClick={refresh}>
                  Réessayer
                </Button>
              }
            />
          ) : fields.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Aucune information libre" />
          ) : (
            <Form
              layout="vertical"
              size="small"
              className="grid grid-cols-2 gap-x-3 gap-y-1 [&_.ant-form-item]:mb-0! [&_.ant-form-item-label]:pb-px!"
            >
              {fields.map((field, index) => {
                const dirtyField = Object.hasOwn(changes, field.name)
                const invalidField = dirtyField && !validFreeFieldValue(field, values[field.name])
                const id = `document-free-field-${index}`
                return (
                  <Form.Item
                    key={field.name}
                    htmlFor={id}
                    label={
                      <span>
                        {field.name}
                        {dirtyField && <span className="ml-1 text-green-600">•</span>}
                      </span>
                    }
                    tooltip={field.comment || undefined}
                    className={field.type === 'text' && field.size > 30 ? 'col-span-2' : ''}
                    validateStatus={invalidField ? 'error' : undefined}
                    help={invalidField ? 'Saisissez une valeur valide.' : undefined}
                  >
                    <FieldInput
                      id={id}
                      field={field}
                      value={values[field.name]}
                      disabled={saving || !canEditFreeField(field)}
                      onChange={(value) =>
                        setValues((previous) => ({ ...previous, [field.name]: value }))
                      }
                    />
                  </Form.Item>
                )
              })}
            </Form>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-gray-300 bg-gradient-to-t from-white to-gray-100 p-2">
          <Button size="small" disabled={saving} onClick={onClose}>
            Fermer
          </Button>
          <Button
            size="small"
            disabled={!dirty || saving || loading || !!error}
            onClick={() =>
              setValues(Object.fromEntries(fields.map((field) => [field.name, field.value])))
            }
          >
            Annuler
          </Button>
          <Button
            size="small"
            type="primary"
            disabled={!dirty || invalid || loading || !!error}
            loading={saving}
            onClick={handleSave}
          >
            Enregistrer
          </Button>
        </div>
      </div>
    </DesktopWindow>
  )
}

export default function DocumentInfoList({ open, onClose, docType, docNumber }) {
  const company = useSyncExternalStore(subscribeCompany, getCompany, () => null)
  if (!open) return null
  return (
    <DocumentFreeFieldsEditor
      key={JSON.stringify([company, docType, docNumber])}
      onClose={onClose}
      docType={docType}
      docNumber={docNumber}
    />
  )
}
