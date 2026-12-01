/** Key of the default session, which collects all submissions without `?session=`. */
export const DEFAULT_SESSION_KEY = 'DEFAULT'

/**
 * Version of the task wording in the sorting view (`sort.task`, all languages); bump on every
 * change of the wording. Each submission stores it as `SortState.taskVersion`.
 */
export const TASK_VERSION = 2

/** Task version of submissions stored before versioning, i.e. without `SortState.taskVersion`. */
export const UNVERSIONED_TASK_VERSION = 1
