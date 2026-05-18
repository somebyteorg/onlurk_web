import instance from '@/utils/ky'
import Compressor from 'compressorjs'
import { UploadCustomRequestOptions } from 'naive-ui'
import { nMessage, nNotification } from '@/utils/naive'

export const UploadFile = (
  file: File,
  upload_progress = (number) => {},
): Promise<{
  url: string
  path: string
}> =>
  new Promise(async (resolve, reject) => {
    upload_progress(10)

    let compressor_file: Blob = await new Promise((resolve) => {
      new Compressor(file, {
        success(row) {
          resolve(row)
        },
        error(error) {
          console.error(error)
          resolve(file)
        },
      })
    })

    let form_data = new FormData()
    form_data.append('file', compressor_file)

    upload_progress(20)

    instance
      .post(`/api/file/upload`, {
        timeout: false,
        body: form_data,
        retry: 1,
      })
      .then(async (res) => {
        resolve(await res.json())
      })
      .catch((err) => {
        console.error(err)
        reject(err)
      })
  })

export const uploadFileRequest = async (options: UploadCustomRequestOptions) => {
  let progress = (percent: number) =>
      options.onProgress({
        percent,
      }),
    error = (message: string) => {
      console.error(message)
      nMessage().error(message, {
        duration: 1000 * 10,
      })
      options.onError()
      throw new Error(message)
    }

  progress(1)

  let file = <File>options.file.file

  if (file.type.startsWith('image/')) {
    options.file.thumbnailUrl = URL.createObjectURL(file)
  }

  let file_upload_data = await UploadFile(file, (upload_progress) => {
    progress(upload_progress)
  }).catch((err) => {
    error(`上传失败 ${err}`)
  })

  options.file.fullPath = file_upload_data.path
  options.onFinish()
}
