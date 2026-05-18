<template>
  <vue-advanced-chat
    :height="chat_height"
    :current-user-id="storeSign.user_id?.toString()"
    :rooms="JSON.stringify(chat_rooms)"
    :loading-rooms="chat_room_loading"
    :rooms-loaded="chat_room_loaded"
    :room-id="chat_room_id"
    :load-first-room="true"
    :custom-search-room-enabled="false"
    :messages="JSON.stringify(chat_messages)"
    :messages-loaded="chat_message_loaded"
    :room-actions.prop="[
      {
        name: 'room_exit',
        title: '退出房间',
      },
    ]"
    :menu-actions.prop="[
      {
        name: 'room_info',
        title: '房间详情',
      },
      {
        name: 'room_exit',
        title: '退出房间',
      },
    ]"
    :message-actions.prop="[
      {
        name: 'replyMessage',
        title: '回复',
      },
      {
        name: 'deleteMessage',
        title: '删除',
        onlyMe: true,
      },
    ]"
    :message-selection-actions="JSON.stringify(chat_actions_message_selection)"
    :show-search="storeSign.is_sign"
    :show-add-room="storeSign.is_sign"
    :show-send-icon="true"
    :show-emojis="false"
    :show-reaction-emojis="false"
    :text-messages.prop="{
      ROOMS_EMPTY: '暂无房间',
      ROOM_EMPTY: '未选择房间',
      NEW_MESSAGES: '新消息',
      MESSAGE_DELETED: '消息已删除',
      MESSAGES_EMPTY: '空空如也',
      CONVERSATION_STARTED: '开始于',
      TYPE_MESSAGE: '说点什么',
      SEARCH: '搜索房间',
      IS_ONLINE: '在线',
      LAST_SEEN: '最后登录',
      IS_TYPING: '正在输入',
      CANCEL_SELECT_MESSAGE: '取消选择',
    }"
    :show-footer="storeSign.is_sign && chat_show_footer"
    :theme="storeTheme.theme_name"
    accepted-files="image/*"
    :multiple-files="true"
    emoji-data-source="emoji.json"
    @fetch-messages="handlerMessageList"
    @fetch-more-rooms="handlerRoomMore"
    @send-message="handlerMessageSend"
    @delete-message="handlerMessageDelete"
    @open-failed-message="handlerMessageFailed"
    @add-room="handlerRoomAdd"
    @search-room="handlerRoomSearch"
    @room-action-handler="handlerActionRoom"
    @menu-action-handler="handlerActionMenu"
    @message-selection-action-handler="handlerMessageActionSelection"
    @typing-message="handlerMessageTyping"
  >
  </vue-advanced-chat>
</template>

<script setup lang="tsx">
  import { ref } from 'vue'
  import { useDebounceFn, useClipboard } from '@vueuse/core'
  import { nDialog, nMessage, nModel } from '@/utils/naive'
  import { register } from 'vue-advanced-chat'
  import { dayjs } from '@common/dayjs'
  import instance from '@/utils/ky'
  import { UploadFile, uploadFileRequest } from '@/utils/file'
  import themeStore from '@/stores/theme.ts'
  import signStore from '@/stores/sign.ts'

  register()

  const chat_height = `${window.innerHeight - 75}px`

  const storeTheme = themeStore(),
    storeSign = signStore()

  const { copy } = useClipboard()

  const formatMessageFile = (file) => {
      let file_type = file.type,
        file_url = file.url

      return {
        url: file_url,
        type: file_url.split('.').at(-1),
        audio: file_type == 'audio',
        duration: file.duration,
        size: file.size,
      }
    },
    formatMessage = (room_code, item) => {
      return {
        api_message_index: item.message_index,
        api_replay_message_index: item.replay_message?.message_index,
        room_code,
        _id: item.message_index,
        id: item.message_index,
        indexId: item.message_index,
        content: item.message_content,
        senderId: item.user.user_id.toString(),
        username: item.user.nickname,
        avatar: item.is_self ? null : item.user.avatar_url,
        date: dayjs(item.created_at).format('YYYY-MM-DD HH:mm'),
        timestamp: room_code == 'notify' ? null : dayjs(item.created_at).format(':ss'),
        system: false,
        saved: true,
        distributed: true,
        seen: true,
        deleted: Boolean(item.user_deleted),
        failure: false,
        disableActions: false,
        disableReactions: true,
        files: item.files.map((file) => formatMessageFile(file)),
        replyMessage: item.replay_message
          ? {
              content: item.replay_message.message_content,
              senderId: item.replay_message.user_id.toString(),
              files: item.replay_message.files.map((file) => formatMessageFile(file)),
            }
          : null,
      }
    }

  const apiRoomList = async (is_reset = false) => {
      if (is_reset) {
        chat_room_loading.value = true
        chat_rooms.value = []
      }

      let data: any = await instance
        .get('/api/chat/room/list', {
          searchParams: {
            search: chat_room_search.value,
            page: PAGE_ROOM,
            page_size: 10,
          },
        })
        .json()

      let rooms = []
      for (let item of data.items) {
        rooms.push({
          api_item: item,
          api_room_code: item.room_code,
          id: item.room_id,
          roomId: item.room_code,
          roomName: item.room_name,
          avatar: item.room_avatar_url,
          unreadCount: item.user_unread_count,
          lastMessage: null,
          users: [],
          typingUsers: [],
        })
      }

      chat_rooms.value = [...chat_rooms.value, ...rooms]

      /**
       * bug search
       * https://github.com/advanced-chat/vue-advanced-chat/issues/555
       * chat_room_loading
       */
      chat_room_loaded.value = chat_room_search.value ? true : !data.has_more
      chat_room_loading.value = false
    },
    apiMessageFitter = (message_fitter_id) => chat_messages.value.find((message) => message.api_message_index == message_fitter_id || message._id == message_fitter_id),
    apiMessageSend = (message_index) => {
      let message = apiMessageFitter(message_index)
      message.failure = false

      instance
        .post('/api/chat/message/send', {
          json: {
            room_code: message.room_code,
            content: message.content,
            replay_message_index: message.api_replay_message_index,
            files: message.files.map((file) => {
              return {
                type: ['audio', 'image'].includes(file.api_file_type) ? file.api_file_type : 'file',
                path: file.api_file_path,
                size: file.size,
                duration: file.duration * 100,
              }
            }),
          },
        })
        .then(async (res) => {
          let data = await res.json()
          message.api_message_index = data.message_index
          message.id = data.message_index
          message.saved = true
          message.disableActions = false
        })
        .catch((err) => {
          console.error(err)
          // nMessage().error(`消息发送失败: ${err}`)
          message.failure = true
        })
    },
    apiGetRoomOnlineUser = async () => {
      let data = await instance
        .get('/api/chat/room/online', {
          searchParams: {
            room_code: DATA_ROOM_CODE,
            page_size: 10,
          },
        })
        .json()

      let users = []
      for (let row of data.items) {
        users.push({
          _id: row.user_id.toString(),
          username: row.nickname,
          avatar: row.avatar_url,
          status: {
            state: row.is_online ? 'online' : 'offline',
            lastChanged: dayjs(row.updated_at).fromNow(),
          },
        })
      }

      chat_rooms.value.find((chat_room) => chat_room.api_room_code == DATA_ROOM_CODE).users = users
    },
    apiRoomExit = (room_code) => {
      nDialog().warning({
        title: `将退出此房间`,
        negativeText: '我在想想',
        positiveText: '退吧',
        onPositiveClick: async () => {
          await instance
            .put('/api/chat/room/exit', {
              searchParams: {
                room_code,
              },
            })
            .then(() => {
              nMessage().success('退出成功')
              apiRoomList(true)
            })
        },
      })
    }

  const chat_rooms = ref([]),
    chat_room_loading = ref(true),
    chat_room_loaded = ref(false),
    chat_room_id = ref(),
    chat_messages = ref([]),
    chat_message_loaded = ref(false),
    chat_actions_message_selection = ref([]),
    chat_show_footer = ref(false)

  let PAGE_ROOM = 0,
    PAGE_MESSAGE_INDEX = 0,
    DATA_ROOM_CODE = null

  const handlerRoomAdd = async () => {
    let form_ref = ref(),
      form_data = ref({}),
      form_rules = {
        name: [
          {
            required: true,
            type: 'string',
            message: '得有个3-30的房间名',
            trigger: 'input',
            min: 3,
            max: 30,
          },
        ],
        description: [
          {
            required: true,
            type: 'string',
            message: '得有200字内的简介',
            trigger: 'input',
            max: 200,
          },
        ],
      }

    let avatarUpload = (file_lists) => {
      form_data.value.avatar_path = file_lists[0]?.fullPath
    }

    let submit_loading = ref(false)

    let model = nModel().create({
      maskClosable: false,
      title: `新建房间`,
      preset: 'card',
      style: {
        width: '80%',
        maxWidth: '400px',
      },
      content: () => (
        <n-form ref={form_ref} model={form_data.value} rules={form_rules}>
          <n-form-item label="房间头像" path="avatar">
            <n-upload max={1} accept="image/*" custom-request={uploadFileRequest} onUpdateFileList={avatarUpload} list-type="image-card" show-preview-button={false}>
              上传头像
            </n-upload>
          </n-form-item>
          <n-form-item label="房间名称" path="name">
            <n-input v-model:value={form_data.value.name} type="text" placeholder="请输入房间名称" minlength="3" maxlength="30" show-count clearable />
          </n-form-item>
          <n-form-item label="房间简介" path="description">
            <n-input v-model:value={form_data.value.description} type="textarea" placeholder="请输入房间简介" maxlength="200" show-count clearable />
          </n-form-item>
          <n-form-item label="是否公开" path="is_public">
            <n-switch v-model:value={form_data.value.is_public}>
              {{
                checked: () => '公开 可通过房间名称搜索加入',
                unchecked: () => '隐藏 只能通过房间编码加入',
              }}
            </n-switch>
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
              .post('/api/chat/room/create', {
                json: form_data.value,
              })
              .then(async () => {
                nMessage().success(`创建成功 可让伙伴搜索房间编码加入`)
                apiRoomList(true)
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
  }

  const chat_room_search = ref(),
    handlerRoomSearch = useDebounceFn((event) => {
      chat_room_search.value = event.detail[0].value
      if (!chat_room_search.value) {
        chat_room_loading.value = true
      }
      PAGE_ROOM = 1
      chat_rooms.value = []
      apiRoomList()
    }, 300),
    handlerRoomMore = () => {
      chat_room_loaded.value = false
      PAGE_ROOM += 1
      apiRoomList()
    }

  handlerRoomMore()

  const handlerActionRoom = (event) => {
    let detail = event.detail[0],
      room_code = detail.roomId,
      action_name = detail.action.name

    switch (action_name) {
      case 'room_exit':
        apiRoomExit(room_code)
        break
      default:
        break
    }
  }

  const handlerActionMenu = async (event) => {
    let detail = event.detail[0],
      room_code = detail.roomId,
      action_name = detail.action.name

    switch (action_name) {
      case 'room_info':
        let room_info = await instance
          .get('/api/chat/room/info', {
            searchParams: {
              room_code,
            },
          })
          .json()

        nModel().create({
          title: `${room_info.room_name} 的房间信息`,
          showIcon: false,
          preset: 'dialog',
          content: () => (
            <div>
              <p>
                房间编码: <code>{room_info.room_code}</code>
              </p>
              <p>用户总数: {room_info.count_user}</p>
              <p>消息总数: {room_info.count_message}</p>
              <p>创建时间: {dayjs(room_info.created_at).format('YYYY-MM-DD HH:mm')}</p>
              <p>房间简介: {room_info.room_description}</p>
            </div>
          ),
        })
        break

      case 'room_exit':
        apiRoomExit(room_code)
        break

      default:
        break
    }
  }

  const handlerMessageList = async (event) => {
    let detail = event.detail[0],
      room = detail.room,
      room_api_item = room.api_item,
      is_reset = detail.options?.reset

    DATA_ROOM_CODE = room_api_item.room_code

    if (is_reset) {
      chat_messages.value = []
      chat_message_loaded.value = false
      PAGE_MESSAGE_INDEX = room_api_item.last_read_message_index
      chat_show_footer.value = room.api_item.room_is_speak
      apiGetRoomOnlineUser()
    }

    let data: any = await instance
      .get('/api/chat/message/list', {
        searchParams: {
          room_code: DATA_ROOM_CODE,
          last_message_index: PAGE_MESSAGE_INDEX,
          sort: 'up',
          page_size: 12,
        },
      })
      .json()

    PAGE_MESSAGE_INDEX = data.items.at(-1)?.message_index

    let items = []
    for (let item of data.items.reverse()) {
      items.push(formatMessage(room_api_item.room_code, item))
    }

    PAGE_MESSAGE_INDEX = items[0]?.api_message_index
    chat_messages.value = [...items, ...chat_messages.value]

    chat_message_loaded.value = !data.has_more
  }

  const handlerMessageSend = async (event) => {
    let detail = event.detail[0]

    let files = []
    for (let file of detail.files || []) {
      nMessage().info(`正在发送文件 ${file.name}`)
      let file_upload = await UploadFile(file.blob),
        file_is_audio = Boolean(file.audio)
      files.push({
        name: file.name,
        size: file.size,
        type: file_is_audio ? 'mp3' : file.extension,
        audio: file_is_audio,
        duration: file.duration || 0,
        url: file_upload.url,
        api_file_type: file.type.split('/')[0],
        api_file_path: file_upload.path,
      })
    }

    let message_replay = detail.replyMessage || null

    let _id = dayjs().valueOf()
    chat_messages.value.push({
      api_message_index: null,
      api_replay_message_index: message_replay?.api_message_index,
      room_code: detail.roomId,
      _id,
      id: null,
      indexId: _id,
      content: detail.content,
      senderId: storeSign.user_id.toString(),
      username: storeSign.user_nickname,
      date: dayjs().format('YYYY-MM-DD HH:mm'),
      timestamp: dayjs().format(':ss'),
      system: false,
      saved: false,
      distributed: false,
      seen: false,
      deleted: false,
      failure: false,
      disableActions: true,
      disableReactions: true,
      files,
      replyMessage: message_replay
        ? {
            content: message_replay.content,
            senderId: message_replay.senderId,
            files: message_replay.files,
          }
        : null,
    })

    apiMessageSend(_id)
  }

  const handlerMessageDelete = async (event) => {
    let message = event.detail[0].message
    nDialog().warning({
      title: `将删除此消息`,
      negativeText: '点错了',
      positiveText: '没点错',
      onPositiveClick: () => {
        instance
          .delete('/api/chat/message/delete', {
            searchParams: {
              room_code: message.room_code,
              message_index: message.api_message_index,
            },
          })
          .then(async () => {
            apiMessageFitter(message._id).deleted = true
            nMessage().success('删除成功')
          })
      },
    })
  }

  const handlerMessageFailed = async (event) => {
    nMessage().info('正在重新发送')
    apiMessageSend(event.detail[0].message._id)
  }

  const handlerMessageActionSelection = async (event) => {}

  const handlerMessageTyping = async (event) => {}

  const event = () => {
    let user_token_sse = storeSign.user_token_sse
    if (!user_token_sse) {
      return
    }
    const sse = new EventSource(`/sse/${user_token_sse}`)

    sse.addEventListener('start', (res) => {})

    sse.addEventListener('disconnect', (res) => {
      nMessage().warning(`已再其他地方登录 当前消息已离线`)
    })

    sse.addEventListener('chat_message_create', (res) => {
      let data = JSON.parse(res.data)

      if (data.room_code != DATA_ROOM_CODE) {
        return
      }

      let message_data = data.message
      if (message_data.user.user_id == storeSign.user_id) {
        apiMessageFitter(message_data.message_index).distributed = true
      } else {
        chat_messages.value.push(formatMessage(data.room_code, message_data))
      }
    })

    sse.addEventListener('chat_message_delete', (res) => {
      let data = JSON.parse(res.data)

      if (data.room_code != DATA_ROOM_CODE) {
        return
      }

      apiMessageFitter(data.message_index).deleted = true
    })

    sse.onerror = (err) => {
      console.error(`sse error: ${err}`)
      nMessage().error(`实时消息连接失败`)
    }
  }

  event()
</script>

<style scoped lang="stylus"></style>
