/**
 * Регистрация корневого компонента для Expo.
 * Отдельный файл от App.tsx — требование `expo` (main в package.json).
 */

import { registerRootComponent } from 'expo'
import App from './App.tsx'

registerRootComponent(App)
