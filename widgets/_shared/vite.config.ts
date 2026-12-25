// The @shared alias the tests need: the configuration every widget gets.
import { widgetViteConfig } from "./vite.ts"

export default widgetViteConfig(import.meta.dirname)
