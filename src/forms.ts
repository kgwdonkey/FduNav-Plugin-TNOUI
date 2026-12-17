import { mobile } from './mobile'

// FduNav's frame omits allow-forms. Preserve React handlers for the stock
// login, settings, chat and calendar forms without submitting to any URL.
const submitter = 'button[type=submit], button:not([type]), input[type=submit]'
type Submit = HTMLButtonElement | HTMLInputElement

function submit(button: Submit) {
    const form = button.form
    if (!form || button.matches(':disabled')) return
    if (form.noValidate || button.formNoValidate || form.reportValidity()) {
        form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: button }))
    }
}

export function bindForms() {
    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || !(event.target instanceof Element)) return
        const button = event.target.closest<Submit>(submitter)
        if (button?.form) {
            event.preventDefault()
            submit(button)
        }
    })
    document.addEventListener('keydown', (event) => {
        const field = event.target
        if (
            event.defaultPrevented ||
            event.isComposing ||
            event.key !== 'Enter' ||
            !(field instanceof HTMLInputElement) ||
            !['text', 'search', 'email', 'number', 'password', 'tel', 'url'].includes(field.type)
        )
            return
        const button = field.form?.querySelector<Submit>(submitter)
        if (button) {
            event.preventDefault()
            submit(button)
        }
    })
    document.addEventListener(
        'keydown',
        (event) => {
            const field = event.target
            if (
                event.key !== 'Enter' ||
                event.shiftKey ||
                (mobile && matchMedia('(pointer: coarse)').matches) ||
                event.isComposing ||
                !(field instanceof HTMLTextAreaElement) ||
                !field.form?.matches('.chat-composer')
            )
                return
            event.preventDefault()
            event.stopPropagation()
            const button = field.form.querySelector<Submit>(submitter)
            if (button) submit(button)
        },
        true
    )
}
