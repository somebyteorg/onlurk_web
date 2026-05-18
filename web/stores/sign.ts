import { defineStore } from 'pinia'
import { ref } from 'vue'

export default defineStore(
  'sign',
  () => {
    const user_token = ref(),
      user_token_sse = ref(),
      user_id = ref(),
      user_nickname = ref(),
      is_sign = computed(() => Boolean(user_token.value))

    const tokenRemove = () => {
        user_token.value = null
        user_id.value = null
        user_nickname.value = null
      },
      signIn = (token: string, token_sse: string, row_user_id: number, row_nickname: string) => {
        user_token.value = token
        user_token_sse.value = token_sse
        user_id.value = row_user_id
        user_nickname.value = row_nickname
      },
      signOut = async () => {
        tokenRemove()
      },
      updateNickname = (row_nickname: string) => {
        user_nickname.value = row_nickname
      }

    return {
      user_id,
      user_token,
      user_token_sse,
      user_nickname,
      is_sign,
      tokenRemove,
      signIn,
      signOut,
      updateNickname,
    }
  },
  {
    persist: {
      pick: ['user_token', 'user_token_sse', 'user_id', 'user_nickname'],
    },
  },
)
