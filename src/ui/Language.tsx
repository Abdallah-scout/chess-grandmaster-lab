import { LANGS, getLang, setLanguage, tr, type Lang } from '../i18n'

/** Every language is listed under its own name, so you can find yours even when the page is in another one. */
export const LanguagePicker = () => (
  <label className="lang"><span className="sr">{tr`Language`}</span>
    <select value={getLang()} onChange={(e) => setLanguage(e.target.value as Lang)}>{Object.entries(LANGS).map(([k, n]) => <option key={k} value={k} lang={k}>{n}</option>)}</select></label>
)
