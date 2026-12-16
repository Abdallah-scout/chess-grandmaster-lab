import { tr } from '../i18n'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { install, system, useInstall, type System } from '../install'
import { APK, APP, REPO, SITE } from '../site'

const get = (file: string) => `${REPO}/releases/latest/download/ChessGrandmasterLab-${file}`
const Get = ({ file, children }: { file: string; children: ReactNode }) => <a className="btn main" href={get(file)} target={APP ? '_blank' : undefined} rel="noreferrer">{children}</a>
const Line = ({ children }: { children: string }) => <code className="cmd" dir="ltr" tabIndex={0}>{children}</code>
const Site = () => <a href={SITE} dir="ltr" target="_blank" rel="noreferrer">{SITE.replace('https://', '').replace(/\/$/, '')}</a>

const NAMES: Record<System, string> = { windows: 'Windows', arch: 'Arch Linux', linux: 'Linux', mac: 'Mac', android: 'Android', iphone: tr`iPhone and iPad` }
const HOW: Record<System, () => ReactNode> = {
  windows: () => <><div className="row"><Get file="Windows.exe">{tr`Download for Windows`}</Get></div><p>{tr`Open the file and the app installs itself.`}</p><p className="note">{tr`Windows may warn that the publisher is unknown, because a paid signature is missing. If you downloaded it from this page, choose More info, then Run anyway.`}</p></>,
  arch: () => <><div className="row"><Get file="Arch.pacman">{tr`Download for Arch`}</Get></div><p>{tr`Then run this in the download folder. It also works on Manjaro and EndeavourOS.`}</p><Line>sudo pacman -U ./ChessGrandmasterLab-Arch.pacman</Line></>,
  linux: () => <><div className="row"><Get file="Debian-Ubuntu.deb">{tr`Ubuntu, Debian, Mint`}</Get><Get file="Fedora.rpm">{tr`Fedora`}</Get><Get file="Linux.AppImage">{tr`Any other Linux`}</Get></div><p>{tr`Open the file with your software centre, or run the line for your system in the download folder.`}</p><Line>sudo apt install ./ChessGrandmasterLab-Debian-Ubuntu.deb</Line><Line>sudo dnf install ./ChessGrandmasterLab-Fedora.rpm</Line><Line>chmod +x ChessGrandmasterLab-Linux.AppImage; ./ChessGrandmasterLab-Linux.AppImage</Line></>,
  mac: () => <><div className="row"><Get file="Mac.dmg">{tr`Download for Mac`}</Get></div><p>{tr`Open the file and drag the app into Applications.`}</p><p className="note">{tr`The app is not registered with Apple, so the Mac blocks the first start. Allow it in System Settings, Privacy & Security, Open Anyway. Without a download: open the website in Safari and choose File, Add to Dock.`}</p></>,
  android: () => <>{APK && <div className="row"><Get file="Android.apk">{tr`Download for Android`}</Get></div>}<p>{tr`Open this address in Chrome, then choose Install app in the menu:`}{' '}<Site /></p></>,
  iphone: () => <p>{tr`Open this address in Safari, tap Share, then Add to Home Screen:`}{' '}<Site /></p>,
}

export default function Install() {
  const { offer, installed } = useInstall(), mine = system(), rest = (Object.keys(NAMES) as System[]).filter((s) => s !== mine)
  return (
    <>
      <div className="head"><div><h1>{tr`Get the app`}</h1><p>{tr`Free on every device, without an account. Once installed it opens without internet.`}</p></div></div>
      <div className="stack getapp">
        {mine && <section className="panel stack mine"><h2>{tr`For this device: ${NAMES[mine]}`}</h2>
          {installed ? <p>{tr`The app is installed on this device. It also opens without internet.`}</p> : <>
            {offer && <><div className="row"><button className="btn main" onClick={() => void install()}>{tr`Install on this device`}</button></div><p className="note">{tr`This installs it straight from the browser and updates by itself.`}</p></>}
            {HOW[mine]()}
            {mine === 'iphone' && <p className="note">{tr`Safari can delete the data of a page you have not opened for a week. The app on the home screen is not affected, so install it before you start training.`}</p>}</>}
        </section>}
        <div className="cols wide">{rest.map((s) => <section className="panel stack" key={s}><h2>{NAMES[s]}</h2>{HOW[s]()}</section>)}</div>
        <p className="note">{tr`Each app keeps its own training data. To take yours along, save a backup in Settings and restore it in the other app.`}{' '}<Link to="/settings">{tr`Settings`}</Link>. {tr`For a newer version, download the file again. Your data stays.`}{' '}<a href={`${REPO}/releases`} target="_blank" rel="noreferrer">{tr`All versions and the source code`}</a></p>
      </div>
    </>
  )
}
