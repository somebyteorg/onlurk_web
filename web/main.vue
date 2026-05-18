<template>
  <n-config-provider :theme="storeTheme.getTheme" :locale="zhCN" :date-locale="dateZhCN">
    <n-global-style />
    <n-card
      :bordered="false"
      :content-style="{
        padding: 0,
      }"
    >
      <template #header>
        <n-button text @click="storeTheme.triggerTheme()">隔岸火</n-button>
      </template>
      <template #header-extra>
        <n-dropdown v-if="storeSign.is_sign" :options="header_options" @select="headerOptions">
          <n-button quaternary>hi, {{ storeSign.user_nickname }}</n-button>
        </n-dropdown>
        <n-button v-else type="primary" @click="signShow">点击登录</n-button>
      </template>
      <chat />
    </n-card>
  </n-config-provider>
</template>

<script setup lang="tsx">
  import chat from '@/chat.vue'
  import { ref } from 'vue'
  import { useClipboard } from '@vueuse/core'
  import { zhCN, dateZhCN } from 'naive-ui'
  import { nDialog, nMessage, nModel } from '@/utils/naive'
  import instance from '@/utils/ky'
  import { uploadFileRequest } from '@/utils/file'
  import themeStore from '@/stores/theme.ts'
  import signStore from '@/stores/sign.ts'
  import { Person24Regular, Copy24Regular, SignOut24Regular } from '@vicons/fluent'

  const storeTheme = themeStore(),
    storeSign = signStore()

  const { copy } = useClipboard()

  const signShow = async () => {
    let uuid = ref(crypto.randomUUID()),
      sign_loading = ref(false)

    let model = nModel().create({
      maskClosable: false,
      title: `请输入登录密钥`,
      preset: 'card',
      style: {
        width: '80%',
        maxWidth: '400px',
      },
      content: () => (
        <div>
          <n-input v-model:value={uuid.value} type="text" placeholder="请输入uuid类型的登录密钥" maxlength="36" clearable />
          <p>请妥善保管密钥,首次登录时系统将随机生成。</p>
        </div>
      ),
      footer: () => (
        <n-button
          tertiary
          class="float-right"
          type="primary"
          loading={sign_loading.value}
          onClick={() => {
            let token = uuid.value
            if (!token) {
              nMessage().error(`登录密钥不可为空`)
              return
            }

            sign_loading.value = true
            instance
              .post('/api/sign/in', {
                json: {
                  token: token,
                },
              })
              .then(async (res) => {
                model.destroy()
                let row: any = await res.json()
                storeSign.signIn(token, row.token_sse, row.user_id, row.nickname)
                copy(token)

                nDialog().success({
                  title: row.is_new ? '注册成功' : `欢迎回来 ${row.nickname}`,
                  closable: false,
                  closeOnEsc: false,
                  maskClosable: false,
                  positiveText: '进入 隔岸火',
                  onPositiveClick: () => {
                    nMessage().info('正在进入中')
                    location.reload()
                  },
                })
              })
              .finally(() => {
                sign_loading.value = false
              })
          }}
        >
          登录
        </n-button>
      ),
    })
  }

  const header_options = [
      {
        label: '修改资料',
        key: 'update_user_info',
        icon: () => (
          <n-icon>
            <Person24Regular />
          </n-icon>
        ),
      },
      {
        label: '复制密钥',
        key: 'copy_token',
        icon: () => (
          <n-icon>
            <Copy24Regular />
          </n-icon>
        ),
      },
      {
        label: '退出登录',
        key: 'sign_out',
        icon: () => (
          <n-icon>
            <SignOut24Regular />
          </n-icon>
        ),
      },
    ],
    headerOptions = async (name) => {
      switch (name) {
        case 'update_user_info':
          nMessage().info(`正在获取中`)

          let form_ref = ref(),
            user_info = await instance.get('/api/user/info').json(),
            user_form = ref(user_info),
            user_rules = {
              nickname: [
                {
                  required: true,
                  type: 'string',
                  message: '得有个3-30位的昵称',
                  trigger: 'input',
                  min: 3,
                  max: 30,
                },
              ],
              email: [
                {
                  required: false,
                  type: 'email',
                  message: '可以填个正确的邮箱',
                  trigger: 'input',
                  max: 50,
                },
              ],
            }

          let avatar_data = [],
            avatarUpload = (file_lists) => {
              user_form.value.avatar_path = file_lists[0]?.fullPath
            },
            avatarRemove = () => {
              user_form.value.avatar_path = null
            },
            user_info_avatar_url = user_info.avatar_url
          if (user_info_avatar_url) {
            user_form.value.avatar_path = user_info.avatar_path
            avatar_data.push({
              url: user_info_avatar_url,
              status: 'finished',
            })
          }

          let submit_loading = ref(false)

          let model = nModel().create({
            maskClosable: false,
            title: `个人信息`,
            preset: 'card',
            style: {
              width: '80%',
              maxWidth: '400px',
            },
            content: () => (
              <n-form ref={form_ref} model={user_form.value} rules={user_rules}>
                <n-form-item label="头像" path="avatar">
                  <n-upload
                    max={1}
                    accept="image/*"
                    default-file-list={avatar_data}
                    custom-request={uploadFileRequest}
                    onUpdateFileList={avatarUpload}
                    onRemove={avatarRemove}
                    list-type="image-card"
                    show-preview-button={false}
                  >
                    上传头像
                  </n-upload>
                </n-form-item>
                <n-form-item label="昵称" path="nickname">
                  <n-input v-model:value={user_form.value.nickname} type="text" placeholder="请输入昵称" clearable />
                </n-form-item>
                <n-form-item label="邮箱" path="email">
                  <n-input v-model:value={user_form.value.email} type="email" placeholder="填写后可获得@类型的通知提醒" clearable />
                </n-form-item>
                <n-form-item label="telegram bot token" path="telegram_bot_token">
                  <n-input v-model:value={user_form.value.telegram_bot_token} type="text" placeholder="填写后将以使用自己的机器人发送消息" maxlength="50" clearable />
                </n-form-item>
              </n-form>
            ),
            footer: () => (
              <n-button
                tertiary
                class="float-right"
                type="primary"
                loading={submit_loading.value}
                onClick={async () => {
                  await form_ref.value?.validate()
                  submit_loading.value = true

                  instance
                    .post('/api/user/info', {
                      json: user_form.value,
                    })
                    .then(async () => {
                      storeSign.updateNickname(user_form.value.nickname)
                      nMessage().success(`更新成功`)
                      model.destroy()
                    })
                    .finally(() => {
                      submit_loading.value = false
                    })
                }}
              >
                保存
              </n-button>
            ),
          })
          break
        case 'copy_token':
          let user_token = storeSign.user_token
          copy(user_token)
          nMessage().success(`复制成功: ${user_token}`)
          break
        case 'sign_out':
          storeSign.signOut()
          nMessage().success(`退出成功`)
          break
        default:
          break
      }
    }
</script>

<style scoped lang="stylus"></style>
