import { useState } from 'react'
import { MessageSquarePlus, Pencil, Trash2 } from 'lucide-react'
import { Alert, Button, Dialog, Input, Spinner } from '@/components/ui'
import { formatTimestamp, MAX_TITLE_LENGTH } from './assistantApi'

export default function ConversationSidebar({
  conversations,
  totalItems,
  hasMore,
  loading,
  loadingMore,
  creating,
  activeId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  onLoadMore,
}) {
  const [renaming, setRenaming] = useState(null)
  const [titleInput, setTitleInput] = useState('')
  const [renameError, setRenameError] = useState('')
  const [savingRename, setSavingRename] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [removing, setRemoving] = useState(false)

  function openRename(conversation) {
    setRenaming(conversation)
    setTitleInput(conversation.title)
    setRenameError('')
  }

  async function submitRename(event) {
    event.preventDefault()
    if (!renaming || savingRename) return
    const cleaned = titleInput.trim()
    if (!cleaned) {
      setRenameError('Enter a conversation title.')
      return
    }
    setSavingRename(true)
    setRenameError('')
    try {
      await onRename(renaming.id, cleaned)
      setRenaming(null)
    } catch (err) {
      setRenameError(err?.message || 'Unable to rename conversation.')
    } finally {
      setSavingRename(false)
    }
  }

  async function confirmDelete() {
    if (!deleting || removing) return
    setRemoving(true)
    setDeleteError('')
    try {
      await onDelete(deleting.id)
      setDeleting(null)
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete conversation.')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div>
          <h2 className="type-label text-foreground">Conversations</h2>
          <p className="text-xs text-muted">{totalItems} saved</p>
        </div>
        <Button size="sm" variant="primary" disabled={creating} onClick={onCreate}>
          <MessageSquarePlus aria-hidden="true" className="h-4 w-4" />
          New chat
        </Button>
      </div>

      {loading && conversations.length === 0 ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted">
          <Spinner label="Loading conversations" />
          <span>Loading chats...</span>
        </div>
      ) : conversations.length === 0 ? (
        <p className="rounded-control border border-dashed border-line bg-canvas p-4 text-xs text-muted">
          No saved conversations yet. Start a new chat or pick a suggested prompt.
        </p>
      ) : (
        <ul className="space-y-1.5" aria-label="Saved conversations">
          {conversations.map(conversation => {
            const selected = conversation.id === activeId
            return (
              <li
                key={conversation.id}
                className={`rounded-control border transition-colors ${
                  selected ? 'border-primary/40 bg-primary-light' : 'border-line bg-surface hover:bg-canvas'
                }`}
              >
                <div className="flex items-start gap-1 p-1.5">
                  <button
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    onClick={() => onSelect(conversation.id)}
                    className="min-w-0 flex-1 rounded-control px-2 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <p className="truncate text-sm font-medium text-foreground">{conversation.title}</p>
                    <p className="truncate text-xs text-muted">{formatTimestamp(conversation.activityAt)}</p>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-8 min-w-8 px-1.5"
                      aria-label={`Rename ${conversation.title}`}
                      onClick={() => openRename(conversation)}
                    >
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="min-h-8 min-w-8 px-1.5 text-error hover:bg-error-light hover:text-error"
                      aria-label={`Delete ${conversation.title}`}
                      onClick={() => { setDeleteError(''); setDeleting(conversation) }}
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {hasMore && (
        <Button variant="outline" size="sm" className="mt-3 w-full" disabled={loadingMore} onClick={onLoadMore}>
          {loadingMore ? 'Loading more...' : 'Load more conversations'}
        </Button>
      )}

      <Dialog
        open={Boolean(renaming)}
        onOpenChange={open => { if (!open && !savingRename) setRenaming(null) }}
        title="Rename conversation"
        footer={
          <>
            <Button variant="outline" disabled={savingRename} onClick={() => setRenaming(null)}>
              Cancel
            </Button>
            <Button type="submit" form="rename-conversation-form" disabled={savingRename}>
              {savingRename ? 'Saving...' : 'Save title'}
            </Button>
          </>
        }
      >
        <form id="rename-conversation-form" onSubmit={submitRename} className="space-y-3">
          <Input
            label="Conversation title"
            required
            helperText={`Maximum ${MAX_TITLE_LENGTH} characters.`}
            maxLength={MAX_TITLE_LENGTH}
            value={titleInput}
            onChange={event => setTitleInput(event.target.value)}
          />
          {renameError && <Alert variant="error">{renameError}</Alert>}
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={open => { if (!open && !removing) setDeleting(null) }}
        title="Delete conversation?"
        description="This permanently deletes the conversation history and any pending proposals. Already confirmed bookings remain intact."
        footer={
          <>
            <Button variant="outline" disabled={removing} onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={removing} onClick={confirmDelete}>
              {removing ? 'Deleting...' : 'Delete conversation'}
            </Button>
          </>
        }
      >
        {deleteError && <Alert variant="error">{deleteError}</Alert>}
      </Dialog>
    </div>
  )
}
