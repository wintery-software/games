/** A WebAssembly file, as wrangler brings one in: compiled. */
declare module '*.wasm' {
  const module: WebAssembly.Module
  export default module
}
