/**
 * A widget's settings (its exported `Settings`, drawn in the SDK's Settings
 * view: Grist's "Open configuration"), made of the same parts in every
 * widget: `useSettings()` saves the options and says when it can't,
 * `SettingsPanel` frames them, `SettingsSection` titles a group, and
 * `SettingSelect` is one choice among a few. The form's own section is
 * `FormFieldsSettings` (form-settings.tsx). A setting only one widget has is
 * drawn by that widget, between these.
 */
import { useId, useState, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"

import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"

import { messages } from "./messages"

/** What `useSettings()` reads of `widget.useGrist()`. */
type Options = {
  readOnly: boolean
  optionsIssue: unknown
  patchWidgetOptions: (patch: Record<string, unknown>) => Promise<unknown>
}

/**
 * Saving the widget's options from its settings. `locked`: they can't be
 * changed (a document open read-only, or options this version can't read).
 * `save` patches them, and `error` says why when Grist refuses, in the
 * library's words or the widget's own (`failed`).
 */
export function useSettings(w: Options, failed?: (error: string) => string): { locked: boolean; error: string | null; save: (patch: Record<string, unknown>) => Promise<void> } {
  const [error, setError] = useState<string | null>(null)
  const t = useMessages(messages)
  async function save(patch: Record<string, unknown>) {
    setError(null)
    try {
      await w.patchWidgetOptions(patch)
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err)
      setError(failed ? failed(why) : t("settingsNotSaved", { error: why }))
    }
  }
  return { locked: w.readOnly || w.optionsIssue !== null, error, save }
}

/** The settings' frame, with what went wrong last under them. */
export function SettingsPanel({ error, children }: { error: string | null; children: ReactNode }) {
  return (
    <div className="flex max-w-xs flex-col gap-2 text-sm">
      {children}
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** A group of settings under a title; `hintId` names its hint for the controls it describes. */
export function SettingsSection({ title, hint, hintId, children }: { title: string; hint?: ReactNode; hintId?: string; children: ReactNode }) {
  return (
    <>
      <h2 className="mt-2 font-medium first:mt-0">{title}</h2>
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {children}
    </>
  )
}

/** One choice among a few, saved when it changes. */
export function SettingSelect<T extends string>({
  label,
  hint,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  value: T
  options: readonly { value: T; label: string }[]
  disabled?: boolean
  onChange: (value: T) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <NativeSelect id={id} aria-describedby={hint ? `${id}-hint` : undefined} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <NativeSelectOption key={o.value} value={o.value}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {hint ? (
        <span id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </div>
  )
}
