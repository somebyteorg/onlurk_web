import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import App from '@/main.vue'

const app = createApp(App)

const pinia = createPinia()
pinia.use(
  createPersistedState({
    key: (id) => `store_${id}`,
  }),
)
app.use(pinia)

app.mount('#app')
