/**
 * Forms, in a frame that can't submit them.
 *
 * Grist 1.7.22 runs a widget saved in the document in a frame without
 * `allow-forms`. There the browser gives up before it checks a field or
 * fires `submit`: "Save" does nothing, `onSubmit` never runs, and only the
 * console says so. These are the steps it leaves out, from the HTML
 * standard's form submission algorithm:
 * https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#form-submission-algorithm
 */

type SubmitButton = HTMLButtonElement | HTMLInputElement

let blocked = false

/**
 * Makes this page's forms submit when its frame can't: a submit button's
 * click, Enter in a field, and `requestSubmit()`. Does nothing in a frame
 * that can, nor when called again. Returns whether the frame can't.
 */
export function submitFormsInBlockedFrame(): boolean {
  if (canSubmitForms()) return blocked
  blocked = true

  window.addEventListener(
    "click",
    (event) => {
      const button = clickedSubmitButton(event)
      if (!button) return
      afterListeners(event, () => {
        // As it is now: its own click may have disabled it, or made it a plain button.
        if (isSubmitButton(button) && button.form && !button.matches(":disabled")) submit(button.form, button)
      })
    },
    true
  )

  // Enter in a field: the browser clicks the form's first submit button, frame or not. Only a form without one is left.
  window.addEventListener(
    "keypress",
    (event) => {
      if (event.key !== "Enter" || !event.isTrusted) return
      const field = event.composedPath()[0]
      // After the field's own `change` event, which the browser fires first.
      setTimeout(() => {
        if (!event.defaultPrevented && field instanceof HTMLInputElement && field.form && submitsOnEnter(field, field.form)) submit(field.form, null)
      })
    },
    true
  )

  const native = HTMLFormElement.prototype.requestSubmit
  HTMLFormElement.prototype.requestSubmit = function (submitter) {
    // Not a submit button of this form: the browser's own error.
    if (submitter && !(isSubmitButton(submitter) && submitter.form === this)) return native.call(this, submitter)
    submit(this, submitter ?? null)
  }
  return true
}

/** Asked of the browser, with a form of our own: the page can't read its frame's `sandbox`. */
function canSubmitForms(): boolean {
  const form = document.createElement("form")
  if (typeof form.requestSubmit !== "function") return true
  let submitted = false
  form.addEventListener("submit", (event) => {
    event.preventDefault()
    event.stopPropagation()
    submitted = true
  })
  document.body.append(form)
  form.requestSubmit()
  form.remove()
  return submitted
}

const submitting = new WeakSet<HTMLFormElement>()

function submit(form: HTMLFormElement, submitter: SubmitButton | null): void {
  // Asked again by its own `submit` or `invalid` listener: once is enough.
  if (!form.isConnected || submitting.has(form)) return
  submitting.add(form)
  try {
    // Focuses the first invalid field and shows its message, as a submission does.
    if (!form.noValidate && !submitter?.formNoValidate && !form.reportValidity()) return
    if (!form.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true, submitter }))) return
  } finally {
    submitting.delete(form)
  }
  if ((submitter?.hasAttribute("formmethod") ? submitter.formMethod : form.method) === "dialog") {
    form.closest("dialog")?.close(submitter?.getAttribute("value") ?? undefined)
    return
  }
  // Nothing took the form: the browser refuses to send it, and says why in the console.
  HTMLFormElement.prototype.submit.call(form)
}

function isSubmitButton(element: unknown): element is SubmitButton {
  return (
    (element instanceof HTMLButtonElement && element.type === "submit") ||
    (element instanceof HTMLInputElement && (element.type === "submit" || element.type === "image"))
  )
}

/** The submit button clicked, itself or something in it. */
function clickedSubmitButton(event: Event): SubmitButton | null {
  const control = event.composedPath().find((node) => node instanceof HTMLButtonElement || node instanceof HTMLInputElement)
  return isSubmitButton(control) ? control : null
}

/** The fields Enter submits from, as Chromium has them: its date fields don't, though the standard lists them. */
const TEXT_FIELDS = new Set(["text", "search", "tel", "url", "email", "password", "number"])

/** A form without a submit button submits on Enter in its only text field. */
function submitsOnEnter(field: HTMLInputElement, form: HTMLFormElement): boolean {
  // `elements` leaves the image buttons out.
  const controls = [...form.elements, ...form.querySelectorAll("input[type=image]")]
  const fields = controls.filter((c) => c instanceof HTMLInputElement && TEXT_FIELDS.has(c.type))
  return !controls.some(isSubmitButton) && fields.length === 1 && fields[0] === field
}

/** `act` when the browser would act: once the event's last listener ran, and unless one prevented it. */
export function afterListeners(event: Event, act: () => void): void {
  const end = () => {
    clearTimeout(stopped)
    window.removeEventListener(event.type, last)
    if (event.defaultPrevented) return
    // Nothing is left to the browser but to log what it blocked.
    event.preventDefault()
    act()
  }
  // Added while the event goes down: the last to hear it, back up at the window.
  const last = (heard: Event) => {
    if (heard === event) end()
  }
  window.addEventListener(event.type, last)
  // A listener may stop the event before the window: the browser acts all the same.
  const stopped = setTimeout(end)
}
