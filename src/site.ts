/** Address of a bundled file. The published web version lives in a subfolder, the local one at the root. */
export const asset = (path: string) => import.meta.env.BASE_URL + path
/** True in the published web version, which has no local server and therefore no language coach. */
export const WEB = import.meta.env.MODE === 'web'
