// Список глав по порядку. Новую главу подключают здесь.
import '@fontsource-variable/manrope'
import '@fontsource-variable/unbounded'
import './style.css'
import { createSite } from './engine.js'
import cover from './chapters/cover.js'
import example from './chapters/example.js'
import quiz from './chapters/quiz.js'

createSite((ctx) => [cover(ctx), example(ctx), quiz(ctx)])
