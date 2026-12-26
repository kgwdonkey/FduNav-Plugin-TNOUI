import type { PluginServices } from '@host/shared/plugins'
import type { Result } from '@host/shared/accounts'
import type { Todo } from '@host/shared/todos'

export function preferRefresh(read: (force: boolean) => Promise<void>) {
    let refresh: Promise<void> | undefined
    return (force = false) => {
        if (refresh) return refresh
        if (!force) return read(false)
        refresh = read(true).finally(() => { refresh = undefined })
        return refresh
    }
}

type TodoServices = {
    accounts: Pick<PluginServices['accounts'], 'getState'>
    todos: Pick<PluginServices['todos'], 'list' | 'save'>
}

export async function toggleTask(
    services: TodoServices,
    task: Todo,
    owner: { username: string; lastLogin: string | null },
    current: () => boolean,
    invalidate: () => void
): Promise<Result<Todo>> {
    const stale = { ok: false, error: '账号状态已变化，请刷新后再操作。' } as const
    if (!current()) return stale
    if (task.elearning) return { ok: false, error: '请在待办列表中查看课程作业。' }
    const [account, list] = await Promise.all([services.accounts.getState(), services.todos.list()])
    if (!current()) return stale
    if (!account.ok || account.data.status !== 'signed-in' || account.data.username !== owner.username ||
        account.data.lastLogin !== owner.lastLogin) {
        invalidate()
        return stale
    }
    if (!list.ok) return list
    const latest = list.data.find(row => row.id === task.id)
    if (!latest || latest.elearning || latest.updatedAt !== task.updatedAt || latest.title !== task.title ||
        latest.notes !== task.notes || latest.dueDate !== task.dueDate || latest.dueTime !== task.dueTime ||
        latest.reminderMinutes !== task.reminderMinutes || latest.completed !== task.completed) {
        return { ok: false, error: '待办已被修改或删除，请核对最新内容。' }
    }
    const { id, title, notes, dueDate, dueTime, reminderMinutes, completed } = latest
    return services.todos.save({ id, title, notes, dueDate, dueTime, reminderMinutes, completed: !completed })
}
