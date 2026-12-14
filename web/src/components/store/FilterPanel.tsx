'use client'

import { Funnel, X } from '@phosphor-icons/react/dist/ssr'
import { useId, useRef, useState } from 'react'

import { countMatches } from '@/lib/domain/filters'
import { QUICK_PRICE_RANGES, type Facet } from '@/lib/domain/listingUi'
import type { FilterDefinition, ListingFilters } from '@/lib/domain/types'

import styles from './FilterPanel.module.css'

export type FilterModel = {
  defs: FilterDefinition[]
  brands: { slug: string; name: string; count: number }[]
  enumOptions: Record<string, { value: string; count: number }[]>
}

const MILLION = 1_000_000

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

/** Empty/invalid input clears the bound; otherwise multiplies by `scale`. */
function parseBound(raw: string, scale: number): number | undefined {
  const n = Number(raw.trim().replace(',', '.'))
  return raw.trim() !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n * scale * 1000) / 1000 : undefined
}

function RangeInputs({
  idBase,
  fromLabel,
  toLabel,
  min,
  max,
  scale,
  onCommit,
}: {
  idBase: string
  fromLabel: string
  toLabel: string
  min?: number
  max?: number
  scale: number
  onCommit(min?: number, max?: number): void
}) {
  const from = useRef<HTMLInputElement>(null)
  const to = useRef<HTMLInputElement>(null)
  const commit = () => onCommit(parseBound(from.current?.value ?? '', scale), parseBound(to.current?.value ?? '', scale))
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    }
  }
  const show = (n?: number) => (n === undefined ? '' : String(Math.round((n / scale) * 1000) / 1000))
  return (
    <div className={styles.rangeRow}>
      <label className={styles.rangeField} htmlFor={`${idBase}-from`}>
        <span>{fromLabel}</span>
        <input
          ref={from}
          id={`${idBase}-from`}
          key={`f${min}`}
          className={styles.input}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          defaultValue={show(min)}
          onBlur={commit}
          onKeyDown={onKey}
        />
      </label>
      <label className={styles.rangeField} htmlFor={`${idBase}-to`}>
        <span>{toLabel}</span>
        <input
          ref={to}
          id={`${idBase}-to`}
          key={`t${max}`}
          className={styles.input}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          defaultValue={show(max)}
          onBlur={commit}
          onKeyDown={onKey}
        />
      </label>
    </div>
  )
}

function Group({ title, children, open = true }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className={styles.group} open={open}>
      <summary className={styles.summary}>{title}</summary>
      <div role="group" aria-label={title} className={styles.groupBody}>
        {children}
      </div>
    </details>
  )
}

function Check({ checked, label, count, onChange }: { checked: boolean; label: string; count?: number; onChange(): void }) {
  return (
    <label className={styles.check}>
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{count === undefined ? label : `${label} (${count})`}</span>
    </label>
  )
}

/** The filter controls. Desktop binds them to the URL; the mobile sheet binds them to a draft. */
export function FilterFields({ model, value, onChange }: { model: FilterModel; value: ListingFilters; onChange(next: ListingFilters): void }) {
  const id = useId()
  const priceActive = (r: (typeof QUICK_PRICE_RANGES)[number]) => value.priceMin === r.min && value.priceMax === r.max
  return (
    <div className={styles.fields}>
      {model.brands.length > 0 ? (
        <Group title="Hãng">
          {model.brands.map((b) => (
            <Check key={b.slug} checked={value.brands.includes(b.slug)} label={b.name} count={b.count} onChange={() => onChange({ ...value, brands: toggle(value.brands, b.slug) })} />
          ))}
        </Group>
      ) : null}

      <Group title="Giá">
        <div className={styles.quick}>
          {QUICK_PRICE_RANGES.map((r) => (
            <button
              key={r.label}
              type="button"
              className={styles.quickBtn}
              aria-pressed={priceActive(r)}
              onClick={() => onChange(priceActive(r) ? { ...value, priceMin: undefined, priceMax: undefined } : { ...value, priceMin: r.min, priceMax: r.max })}
            >
              {r.label}
            </button>
          ))}
        </div>
        <RangeInputs
          idBase={`${id}-price`}
          fromLabel="Từ (triệu ₫)"
          toLabel="Đến (triệu ₫)"
          min={value.priceMin}
          max={value.priceMax}
          scale={MILLION}
          onCommit={(min, max) => {
            if (min !== value.priceMin || max !== value.priceMax) onChange({ ...value, priceMin: min, priceMax: max })
          }}
        />
      </Group>

      <Group title="Tình trạng">
        <Check checked={value.inStockOnly} label="Chỉ còn hàng" onChange={() => onChange({ ...value, inStockOnly: !value.inStockOnly })} />
      </Group>

      {model.defs.map((d) => {
        if (d.kind === 'enum') {
          const opts = model.enumOptions[d.key] ?? []
          if (opts.length === 0) return null
          const sel = Array.isArray(value.attrs[d.key]) ? (value.attrs[d.key] as string[]) : []
          return (
            <Group key={d.key} title={d.label}>
              {opts.map((o) => (
                <Check
                  key={o.value}
                  checked={sel.includes(o.value)}
                  label={o.value}
                  count={o.count}
                  onChange={() => {
                    const left = toggle(sel, o.value)
                    const { [d.key]: _drop, ...rest } = value.attrs
                    onChange({ ...value, attrs: left.length ? { ...rest, [d.key]: left } : rest })
                  }}
                />
              ))}
            </Group>
          )
        }
        const cur = Array.isArray(value.attrs[d.key]) ? {} : ((value.attrs[d.key] as { min?: number; max?: number } | undefined) ?? {})
        return (
          <Group key={d.key} title={d.label}>
            <RangeInputs
              idBase={`${id}-${d.key}`}
              fromLabel={`Từ${d.unit ? ` (${d.unit})` : ''}`}
              toLabel={`Đến${d.unit ? ` (${d.unit})` : ''}`}
              min={cur.min}
              max={cur.max}
              scale={1}
              onCommit={(min, max) => {
                if (min === cur.min && max === cur.max) return
                const { [d.key]: _drop, ...rest } = value.attrs
                onChange({ ...value, attrs: min === undefined && max === undefined ? rest : { ...rest, [d.key]: { min, max } } })
              }}
            />
          </Group>
        )
      })}
    </div>
  )
}

/** "Lọc (n)" button + bottom sheet (native modal dialog). The confirm button shows the live result count. */
export function MobileFilters({
  model,
  facets,
  value,
  activeCount,
  onApply,
}: {
  model: FilterModel
  facets: Facet[]
  value: ListingFilters
  activeCount: number
  onApply(next: ListingFilters): void
}) {
  const dlg = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState(value)
  const total = countMatches(facets, { ...draft, page: 1 })
  const clear = { brands: [], inStockOnly: false, attrs: {}, sort: value.sort, page: 1 } satisfies ListingFilters

  return (
    <>
      <button
        ref={opener}
        type="button"
        className={styles.openBtn}
        onClick={() => {
          setDraft(value)
          dlg.current?.showModal()
        }}
      >
        <Funnel size={18} aria-hidden="true" />
        {`Lọc (${activeCount})`}
      </button>
      <dialog
        ref={dlg}
        className={styles.sheet}
        aria-modal="true"
        aria-label="Bộ lọc"
        onClick={(e) => {
          if (e.target === dlg.current) dlg.current?.close()
        }}
        onClose={() => opener.current?.focus()}
      >
        <div className={styles.sheetHead}>
          <h2 className={styles.sheetTitle}>Bộ lọc</h2>
          <button type="button" className={styles.closeBtn} aria-label="Đóng bộ lọc" onClick={() => dlg.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.sheetBody}>
          <FilterFields model={model} value={draft} onChange={setDraft} />
        </div>
        <div className={styles.sheetFoot}>
          <button type="button" className={styles.clearBtn} onClick={() => setDraft(clear)}>
            Xóa lọc
          </button>
          <button
            type="button"
            className={styles.confirmBtn}
            onClick={() => {
              onApply(draft)
              dlg.current?.close()
            }}
          >
            {`Xem ${total} sản phẩm`}
          </button>
        </div>
      </dialog>
    </>
  )
}
