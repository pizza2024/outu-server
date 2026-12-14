import { useEffect } from 'react'
import { useBeforeUnload, useBlocker } from 'react-router-dom'

export function useUnsavedChanges(when: boolean) {
  useBeforeUnload((event) => {
    if (when) event.preventDefault()
  })
  const blocker = useBlocker(when)
  useEffect(() => {
    if (blocker.state === 'blocked' && window.confirm('当前页面有未保存修改，确定离开吗？')) blocker.proceed()
    else if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])
}
