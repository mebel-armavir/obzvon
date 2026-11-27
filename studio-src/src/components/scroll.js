import { createContext, useContext } from 'react'

/** Ссылка на прокручиваемый контейнер открытого проекта (для параллакса внутри модального окна). */
export const ScrollCtx = createContext(null)
export const useScrollContainer = () => useContext(ScrollCtx)
