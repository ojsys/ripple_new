/** Hidden field that people never fill in but form-filling bots do; the API quietly drops those posts. */
export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>Company website<input type="text" name="company_website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
    </div>
  )
}

/** FormData → plain object, for JSON endpoints. */
export const formJson = (form: HTMLFormElement) => Object.fromEntries(new FormData(form).entries())
