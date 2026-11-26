import React from 'react'
import { DatePicker, Dropdown, Input, Select, Badge, Tooltip } from 'antd'
import {
  CloseOutlined,
  DownOutlined,
  ReloadOutlined,
  SearchOutlined,
  SettingOutlined
} from '@ant-design/icons'

const { RangePicker } = DatePicker

export default function DocumentsToolbar({
  clientOptions,
  clientCode,
  onClientChange,
  dateRange,
  onDateRangeChange,
  search,
  onSearchChange,
  onRefresh,
  activeFilterCount = 0,
  onClearFilters,
  partyLabel = 'Client'
}) {
  const filterContent = (
    <div className="p-3 w-72 flex flex-col gap-3 bg-white shadow-lg rounded border border-gray-200">
      <div>
        <div className="text-[12px] text-gray-600 mb-1">{partyLabel}</div>
        <Select
          allowClear
          showSearch
          size="small"
          className="w-full"
          placeholder={`Tous les ${partyLabel.toLowerCase()}s`}
          options={clientOptions}
          value={clientCode || undefined}
          onChange={onClientChange}
          optionFilterProp="label"
          filterOption={(input, option) =>
            option?.label?.toLowerCase().includes(input.toLowerCase())
          }
        />
      </div>
      <div>
        <div className="text-[12px] text-gray-600 mb-1">Période</div>
        <RangePicker
          size="small"
          className="w-full"
          format="DDMMYY"
          value={dateRange}
          onChange={onDateRangeChange}
        />
      </div>
    </div>
  )

  return (
    <div className="flex items-center gap-4 px-3 py-1.5 border-b border-gray-300 bg-white text-[13px]">
      <Dropdown menu={{ items: [] }} trigger={['click']}>
        <span className="flex items-center gap-1 cursor-pointer text-gray-700 hover:text-blue-600">
          <SettingOutlined /> Fonction <DownOutlined style={{ fontSize: 9 }} />
        </span>
      </Dropdown>

      <Dropdown popupRender={() => filterContent} trigger={['click']}>
        <span className="flex items-center gap-1 cursor-pointer text-gray-700 hover:text-blue-600">
          <SearchOutlined /> Filtrer <DownOutlined style={{ fontSize: 9 }} />
        </span>
      </Dropdown>

      {/* Active filters badge — click to clear all filters */}
      {activeFilterCount > 0 && (
        <Tooltip title="Effacer tous les filtres">
          <Badge count={activeFilterCount} size="small" offset={[2, -2]}>
            <button
              type="button"
              onClick={onClearFilters}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full
                         bg-blue-50 text-blue-700 border border-blue-200
                         hover:bg-blue-100 text-[12px] cursor-pointer whitespace-nowrap"
            >
              Filtres actifs
              <CloseOutlined style={{ fontSize: 9 }} />
            </button>
          </Badge>
        </Tooltip>
      )}

      <div className="flex-1" />

      {/* Refresh button */}
      <Tooltip>
        <button
          type="button"
          onClick={onRefresh}
          className="flex items-center justify-center w-7 h-7 rounded
                     text-gray-600 hover:text-blue-600 hover:bg-gray-100
                     cursor-pointer border-none bg-transparent"
          aria-label="Rafraîchir"
        >
          <ReloadOutlined />
        </button>
      </Tooltip>

      <Input
        size="small"
        suffix={<SearchOutlined className="text-gray-400" />}
        className="w-64"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
      />
    </div>
  )
}
