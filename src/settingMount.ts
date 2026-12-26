const retryDelays = [100, 200, 400, 800, 1200, 1600, 2400]

export function mountRetryDelay(attempt: number, error: unknown, setup?: 'login' | 'preferences') {
    if (setup || !(error instanceof Error) || error.message !== '请先完成账号与消息偏好设置。') return
    return retryDelays[attempt]
}
