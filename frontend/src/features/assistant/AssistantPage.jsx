import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  Bot,
  MessageSquareText,
  PanelLeftOpen,
  RefreshCw,
  SendHorizontal,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner, Textarea } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import ActionProposalCard from './ActionProposalCard'
import AssistantCards from './AssistantCards'
import ConversationSidebar from './ConversationSidebar'
import {
  createConversation,
  createRequestId,
  deleteConversation,
  formatAssistantError,
  formatTimestamp,
  getAssistantStatus,
  getConversation,
  listConversations,
  listMessages,
  MAX_MESSAGE_LENGTH,
  renameConversation,
  sendMessage,
} from './assistantApi'

const SUGGESTED_PROMPTS = [
  'Find a service near me.',
  'Help me book an appointment.',
  'Show my upcoming bookings.',
  'Reschedule my appointment.',
  'Recommend highly rated service providers.',
]

const CONVERSATION_PAGE_SIZE = 20
const MESSAGE_PAGE_SIZE = 20

function sortMessages(items) {
  return [...items].sort((a, b) => a.sequence - b.sequence)
}

function mergeMessages(existing, incoming) {
  const map = new Map()
  for (const item of existing) map.set(`${item.sequence}-${item.role}`, item)
  for (const item of incoming) map.set(`${item.sequence}-${item.role}`, item)
  return sortMessages(Array.from(map.values()))
}

export default function AssistantPage() {
  const { user, requireReauthentication } = useAuth()
  const ownerId = user?.id
  const [searchParams, setSearchParams] = useSearchParams()
  const urlConversationId = searchParams.get('conversation')

  const [status, setStatus] = useState(null)
  const [statusError, setStatusError] = useState(null)

  const [conversations, setConversations] = useState([])
  const [convPage, setConvPage] = useState(0)
  const [convTotal, setConvTotal] = useState(0)
  const [convTotalPages, setConvTotalPages] = useState(0)
  const [loadingConvs, setLoadingConvs] = useState(true)
  const [loadingMoreConvs, setLoadingMoreConvs] = useState(false)
  const [convError, setConvError] = useState(null)
  const [creatingConv, setCreatingConv] = useState(false)

  const [activeId, setActiveId] = useState(urlConversationId || null)
  const [activeConversation, setActiveConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [msgPage, setMsgPage] = useState(0)
  const [msgTotalPages, setMsgTotalPages] = useState(0)
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [loadingOlderMsgs, setLoadingOlderMsgs] = useState(false)
  const [msgError, setMsgError] = useState(null)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)
  const [pendingAttempt, setPendingAttempt] = useState(null)
  const [optimisticMessage, setOptimisticMessage] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  const activeIdRef = useRef(activeId)
  const requestEpochRef = useRef(0)
  const sendAbortRef = useRef(null)
  const sendingRef = useRef(false)
  const inputRef = useRef(null)
  const bottomRef = useRef(null)
  const shouldScrollRef = useRef(true)

  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])

  useEffect(() => {
    return () => {
      sendAbortRef.current?.abort()
    }
  }, [])

  const scrollToBottom = useCallback((behavior = 'auto') => {
    const target = bottomRef.current
    if (!target || typeof target.scrollIntoView !== 'function') return
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: prefersReduced ? 'auto' : behavior, block: 'end' })
  }, [])

  useEffect(() => {
    if (shouldScrollRef.current && (messages.length > 0 || optimisticMessage)) {
      scrollToBottom('smooth')
    }
  }, [messages, optimisticMessage, scrollToBottom])

  const setActiveInUrl = useCallback((id) => {
    const next = new URLSearchParams(searchParams)
    if (id) next.set('conversation', id)
    else next.delete('conversation')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const loadInitialStatus = useCallback(async (signal) => {
    if (!ownerId) return
    setStatusError(null)
    try {
      const data = await getAssistantStatus(ownerId, signal)
      setStatus(data)
    } catch (err) {
      const formatted = formatAssistantError(err, 'status')
      if (formatted) setStatusError(formatted)
    }
  }, [ownerId])

  const loadConversationList = useCallback(async (page = 0, append = false, signal) => {
    if (!ownerId) return
    if (append) setLoadingMoreConvs(true)
    else setLoadingConvs(true)
    setConvError(null)
    try {
      const data = await listConversations(ownerId, { page, size: CONVERSATION_PAGE_SIZE, signal })
      setConvPage(data.page)
      setConvTotal(data.totalItems)
      setConvTotalPages(data.totalPages)
      setConversations(prev => {
        if (!append) return data.items
        const seen = new Set(prev.map(item => item.id))
        return [...prev, ...data.items.filter(item => !seen.has(item.id))]
      })
    } catch (err) {
      const formatted = formatAssistantError(err, 'conversation')
      if (formatted) setConvError(formatted)
    } finally {
      if (!signal?.aborted) {
        setLoadingConvs(false)
        setLoadingMoreConvs(false)
      }
    }
  }, [ownerId])

  const loadConversationMessages = useCallback(async (conversationId, { page = 0, appendOlder = false, signal } = {}) => {
    if (!ownerId || !conversationId) return
    const epoch = ++requestEpochRef.current
    if (appendOlder) {
      shouldScrollRef.current = false
      setLoadingOlderMsgs(true)
    } else {
      shouldScrollRef.current = true
      setLoadingMsgs(true)
      setMsgError(null)
    }
    try {
      const [conv, msgData] = await Promise.all([
        appendOlder ? Promise.resolve(null) : getConversation(ownerId, conversationId, signal),
        listMessages(ownerId, conversationId, { page, size: MESSAGE_PAGE_SIZE, signal }),
      ])
      if (activeIdRef.current !== conversationId || requestEpochRef.current !== epoch) return
      if (conv) setActiveConversation(conv)
      setMsgPage(msgData.page)
      setMsgTotalPages(msgData.totalPages)
      const chronological = sortMessages(msgData.items)
      setMessages(prev => appendOlder ? mergeMessages(chronological, prev) : chronological)
    } catch (err) {
      if (activeIdRef.current !== conversationId || requestEpochRef.current !== epoch) return
      const formatted = formatAssistantError(err, 'conversation')
      if (formatted) {
        setMsgError(formatted)
        if (err?.status === 404 && !appendOlder) {
          setActiveId(null)
          setActiveConversation(null)
          setMessages([])
          setActiveInUrl(null)
        }
      }
    } finally {
      if (activeIdRef.current === conversationId && requestEpochRef.current === epoch && !signal?.aborted) {
        setLoadingMsgs(false)
        setLoadingOlderMsgs(false)
      }
    }
  }, [ownerId, setActiveInUrl])

  useEffect(() => {
    const controller = new AbortController()
    loadInitialStatus(controller.signal)
    loadConversationList(0, false, controller.signal)
    return () => controller.abort()
  }, [loadInitialStatus, loadConversationList])

  useEffect(() => {
    if (!activeId) {
      setActiveConversation(null)
      setMessages([])
      setMsgPage(0)
      setMsgTotalPages(0)
      setMsgError(null)
      return
    }
    const controller = new AbortController()
    loadConversationMessages(activeId, { page: 0, appendOlder: false, signal: controller.signal })
    return () => controller.abort()
  }, [activeId, loadConversationMessages])

  function selectConversation(id) {
    if (id === activeId) {
      setMobileSidebarOpen(false)
      return
    }
    sendAbortRef.current?.abort()
    sendingRef.current = false
    setSending(false)
    setOptimisticMessage(null)
    setSendError(null)
    setPendingAttempt(null)
    setActiveId(id)
    setActiveInUrl(id)
    setMobileSidebarOpen(false)
  }

  async function handleCreateConversation() {
    if (creatingConv) return
    setCreatingConv(true)
    setConvError(null)
    setSendError(null)
    setPendingAttempt(null)
    try {
      const created = await createConversation(ownerId)
      setConversations(prev => [created, ...prev.filter(item => item.id !== created.id)])
      setConvTotal(prev => prev + 1)
      setActiveId(created.id)
      setActiveConversation(created)
      setMessages([])
      setMsgPage(0)
      setMsgTotalPages(0)
      setActiveInUrl(created.id)
      setMobileSidebarOpen(false)
      setAnnouncement('New conversation started.')
      inputRef.current?.focus()
    } catch (err) {
      const formatted = formatAssistantError(err, 'conversation')
      if (formatted) setConvError(formatted)
      if (err?.status === 401) requireReauthentication?.()
    } finally {
      setCreatingConv(false)
    }
  }

  async function handleRenameConversation(id, title) {
    const updated = await renameConversation(ownerId, id, title)
    setConversations(prev => prev.map(item => item.id === id ? updated : item))
    if (activeIdRef.current === id) setActiveConversation(updated)
    setAnnouncement('Conversation renamed.')
  }

  async function handleDeleteConversation(id) {
    await deleteConversation(ownerId, id)
    setConversations(prev => prev.filter(item => item.id !== id))
    setConvTotal(prev => Math.max(0, prev - 1))
    if (activeIdRef.current === id) {
      sendAbortRef.current?.abort()
      sendingRef.current = false
      setSending(false)
      setOptimisticMessage(null)
      setSendError(null)
      setPendingAttempt(null)
      setActiveId(null)
      setActiveConversation(null)
      setMessages([])
      setActiveInUrl(null)
    }
    setAnnouncement('Conversation deleted.')
  }

  async function submitPrompt({ text, requestId, targetConversationId }) {
    const cleaned = text.trim()
    if (!cleaned || sendingRef.current || status?.available === false) return
    if (cleaned.length > MAX_MESSAGE_LENGTH) {
      setSendError({
        message: `Messages must be ${MAX_MESSAGE_LENGTH.toLocaleString()} characters or fewer.`,
        retryMode: 'edit',
        refreshable: false,
      })
      return
    }

    sendingRef.current = true
    setSending(true)
    setSendError(null)
    shouldScrollRef.current = true

    const controller = new AbortController()
    sendAbortRef.current = controller
    const logicalRequestId = requestId || createRequestId()
    let conversationId = targetConversationId ?? activeIdRef.current

    try {
      if (!conversationId) {
        const title = cleaned.slice(0, 60)
        const created = await createConversation(ownerId, { title, signal: controller.signal })
        conversationId = created.id
        activeIdRef.current = created.id
        setActiveId(created.id)
        setActiveConversation(created)
        setConversations(prev => [created, ...prev.filter(item => item.id !== created.id)])
        setConvTotal(prev => prev + 1)
        setActiveInUrl(created.id)
      }

      setPendingAttempt({ conversationId, requestId: logicalRequestId, message: cleaned })
      setOptimisticMessage({
        sequence: Number.MAX_SAFE_INTEGER,
        requestId: logicalRequestId,
        role: 'USER',
        status: 'PENDING',
        content: cleaned,
        createdAt: new Date().toISOString(),
      })
      setDraft('')
      setAnnouncement('Sending message to Serviva assistant.')

      const assistantReply = await sendMessage(ownerId, conversationId, {
        requestId: logicalRequestId,
        message: cleaned,
        signal: controller.signal,
      })

      if (activeIdRef.current !== conversationId) return

      setPendingAttempt(null)
      setOptimisticMessage(null)
      setAnnouncement('Assistant reply received.')

      // Refresh latest turn list so both USER and ASSISTANT messages reflect authoritative sequence & status.
      try {
        const latest = await listMessages(ownerId, conversationId, { page: 0, size: MESSAGE_PAGE_SIZE, signal: controller.signal })
        if (activeIdRef.current === conversationId) {
          setMessages(prev => mergeMessages(prev, latest.items))
          setMsgTotalPages(Math.max(msgTotalPages, latest.totalPages))
        }
      } catch {
        if (activeIdRef.current === conversationId) {
          setMessages(prev => mergeMessages(prev, [
            {
              sequence: assistantReply.sequence - 1,
              requestId: logicalRequestId,
              role: 'USER',
              status: 'COMPLETE',
              content: cleaned,
              createdAt: assistantReply.createdAt,
            },
            assistantReply,
          ]))
        }
      }

      setConversations(prev => {
        const found = prev.find(item => item.id === conversationId)
        if (!found) return prev
        const updated = { ...found, activityAt: assistantReply.createdAt || new Date().toISOString() }
        return [updated, ...prev.filter(item => item.id !== conversationId)]
      })
    } catch (err) {
      if (err?.kind === 'cancelled' || activeIdRef.current !== conversationId) return
      const formatted = formatAssistantError(err, 'message')
      setOptimisticMessage(null)
      setDraft(cleaned)
      if (formatted) setSendError(formatted)
      if (err?.status === 401) {
        requireReauthentication?.()
      } else if (formatted?.retryMode === 'fresh' || formatted?.retryMode === 'edit') {
        setPendingAttempt(null)
      }
      setAnnouncement(formatted?.message || 'Unable to send message.')
    } finally {
      if (sendAbortRef.current === controller) sendAbortRef.current = null
      sendingRef.current = false
      setSending(false)
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault()
    const reuseSameId = pendingAttempt && pendingAttempt.conversationId === activeId && pendingAttempt.message === draft.trim()
    submitPrompt({
      text: draft,
      requestId: reuseSameId ? pendingAttempt.requestId : undefined,
      targetConversationId: activeId,
    })
  }

  function handleComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleFormSubmit(event)
    }
  }

  function handleSuggestedPrompt(prompt) {
    setDraft(prompt)
    setSendError(null)
    inputRef.current?.focus()
  }

  const aiDisabled = status?.available === false
  const displayedMessages = optimisticMessage ? [...messages, optimisticMessage] : messages

  const sidebarContent = (
    <ConversationSidebar
      conversations={conversations}
      totalItems={convTotal}
      hasMore={convPage + 1 < convTotalPages}
      loading={loadingConvs}
      loadingMore={loadingMoreConvs}
      creating={creatingConv}
      activeId={activeId}
      onSelect={selectConversation}
      onCreate={handleCreateConversation}
      onRename={handleRenameConversation}
      onDelete={handleDeleteConversation}
      onLoadMore={() => loadConversationList(convPage + 1, true)}
    />
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="type-page text-foreground">AI Assistant</h1>
            {status && (
              <Badge variant={status.available ? 'success' : 'warning'}>
                {status.available ? 'Online' : 'Unavailable'}
              </Badge>
            )}
          </div>
          <p className="type-secondary mt-1">
            Find services, check real slots, review appointments, and prepare booking proposals in English or Sinhala.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="lg:hidden"
          aria-expanded={mobileSidebarOpen}
          aria-controls="assistant-conversations-mobile"
          onClick={() => setMobileSidebarOpen(open => !open)}
        >
          <PanelLeftOpen aria-hidden="true" className="h-4 w-4" />
          {mobileSidebarOpen ? 'Hide chats' : 'Conversations'}
        </Button>
      </div>

      <Alert variant="info" title="Privacy notice">
        <span className="inline-flex items-start gap-2">
          <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {status?.privacyNotice || 'Chat text is sent to Google Gemini. Keep addresses, credentials, payment information and private details out of chat.'}{' '}
            Addresses, booking notes, and cancellation reasons are entered only inside the secure confirmation dialog.
          </span>
        </span>
      </Alert>

      {statusError && (
        <Alert variant="warning" title="Could not check assistant status">
          <p>{statusError.message}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => loadInitialStatus()}>
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Retry status
          </Button>
        </Alert>
      )}

      {aiDisabled && (
        <Alert variant="warning" title="Assistant generation is currently disabled">
          You can still view, rename, or delete saved conversations and confirm any eligible pending proposals. You can also{' '}
          <Link to="/services" className="font-semibold underline">browse services</Link> directly.
        </Alert>
      )}

      {convError && (
        <Alert variant="error" title="Conversation error">
          <p>{convError.message}</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => loadConversationList(0, false)}>
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            Reload conversations
          </Button>
        </Alert>
      )}

      <div className="sr-only" aria-live="polite" role="status">{announcement}</div>

      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          id="assistant-conversations-mobile"
          aria-label="Assistant conversations"
          className={`${mobileSidebarOpen ? 'block' : 'hidden'} rounded-panel border border-line bg-surface p-3 lg:block`}
        >
          {sidebarContent}
        </aside>

        <section
          aria-label="Chat workspace"
          className="flex min-h-[34rem] flex-col overflow-hidden rounded-panel border border-line bg-surface lg:h-[calc(100dvh-16rem)] lg:min-h-[36rem]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <MessageSquareText aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
              <h2 className="truncate text-sm font-semibold text-foreground">
                {activeConversation ? activeConversation.title : 'New conversation'}
              </h2>
            </div>
            {activeId && (
              <Button
                variant="ghost"
                size="sm"
                disabled={loadingMsgs}
                onClick={() => loadConversationMessages(activeId, { page: 0, appendOlder: false })}
              >
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                Refresh
              </Button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5" role="log" aria-live="polite" aria-label="Conversation messages">
            {msgError && (
              <Alert variant="error" className="mb-4" title="Could not load messages">
                <p>{msgError.message}</p>
                {activeId && (
                  <Button variant="outline" size="sm" className="mt-2" onClick={() => loadConversationMessages(activeId)}>
                    Retry
                  </Button>
                )}
              </Alert>
            )}

            {loadingMsgs && displayedMessages.length === 0 ? (
              <div className="flex h-full items-center justify-center py-12 text-sm text-muted">
                <Spinner label="Loading messages" />
                <span className="ml-2">Loading conversation history...</span>
              </div>
            ) : displayedMessages.length === 0 ? (
              <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-8 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-full bg-primary-light text-primary">
                  <Sparkles aria-hidden="true" className="h-6 w-6" />
                </div>
                <h3 className="type-section mt-4 text-foreground">Welcome to Serviva AI Assistant</h3>
                <p className="type-secondary mt-2 leading-relaxed">
                  Ask in English or Sinhala (සිංහල) to discover services, compare providers, check open slots, view your bookings, or prepare an appointment change. Every booking action requires your explicit confirmation.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2" aria-label="Suggested prompts">
                  {SUGGESTED_PROMPTS.map(prompt => (
                    <Button
                      key={prompt}
                      variant="outline"
                      size="sm"
                      disabled={aiDisabled}
                      onClick={() => handleSuggestedPrompt(prompt)}
                    >
                      {prompt}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {msgPage + 1 < msgTotalPages && (
                  <div className="text-center">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={loadingOlderMsgs}
                      onClick={() => loadConversationMessages(activeId, { page: msgPage + 1, appendOlder: true })}
                    >
                      {loadingOlderMsgs ? 'Loading earlier messages...' : 'Load earlier messages'}
                    </Button>
                  </div>
                )}

                {displayedMessages.map(message => {
                  const isUser = message.role === 'USER'
                  const metadata = message.metadata
                  return (
                    <article
                      key={`${message.requestId}-${message.role}-${message.sequence}`}
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                      aria-label={isUser ? 'Your message' : 'Assistant message'}
                    >
                      {!isUser && (
                        <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-light text-primary">
                          <Bot aria-hidden="true" className="h-4 w-4" />
                        </div>
                      )}
                      <div className={`min-w-0 max-w-[90%] sm:max-w-[82%] ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
                        <div
                          className={`w-full whitespace-pre-wrap break-words rounded-panel px-4 py-2.5 text-sm leading-relaxed ${
                            isUser
                              ? 'bg-primary text-surface'
                              : 'border border-line bg-canvas text-foreground'
                          }`}
                        >
                          {metadata?.type === 'CLARIFICATION' && (
                            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">
                              Clarification needed
                            </p>
                          )}
                          <p>{message.content}</p>
                        </div>

                        {!isUser && metadata?.facts && <AssistantCards facts={metadata.facts} />}
                        {!isUser && metadata?.proposalId && ownerId && (
                          <ActionProposalCard ownerId={ownerId} proposalId={metadata.proposalId} />
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span>{formatTimestamp(message.createdAt)}</span>
                          {message.status === 'PENDING' && <span>Sending...</span>}
                          {message.status === 'FAILED' && (
                            <span className="font-medium text-error">Did not complete</span>
                          )}
                        </div>
                      </div>
                      {isUser && (
                        <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-neutral-light text-foreground">
                          <User aria-hidden="true" className="h-4 w-4" />
                        </div>
                      )}
                    </article>
                  )
                })}
                {sending && (
                  <Card className="inline-flex items-center gap-2 px-3.5 py-2 text-sm text-muted shadow-none">
                    <Spinner size="sm" label="Assistant is thinking" />
                    <span>Thinking and checking live platform data...</span>
                  </Card>
                )}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleFormSubmit} className="border-t border-line bg-canvas p-3 sm:p-4">
            {sendError && (
              <Alert variant="error" className="mb-3" title="Message not sent">
                <p>{sendError.message}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sendError.retryMode === 'same' && pendingAttempt && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={sending || aiDisabled}
                      onClick={() => submitPrompt({
                        text: pendingAttempt.message,
                        requestId: pendingAttempt.requestId,
                        targetConversationId: pendingAttempt.conversationId,
                      })}
                    >
                      Retry same request
                    </Button>
                  )}
                  {sendError.refreshable && activeId && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={loadingMsgs}
                      onClick={() => loadConversationMessages(activeId, { page: 0, appendOlder: false })}
                    >
                      Refresh conversation
                    </Button>
                  )}
                  {sendError.retryMode === 'fresh' && draft.trim() && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={sending || aiDisabled}
                      onClick={() => submitPrompt({ text: draft, targetConversationId: activeId })}
                    >
                      Send as new attempt
                    </Button>
                  )}
                </div>
              </Alert>
            )}

            <label htmlFor="assistant-message-input" className="sr-only">
              Message the Serviva AI Assistant
            </label>
            <div className="flex items-end gap-2">
              <Textarea
                id="assistant-message-input"
                ref={inputRef}
                rows={2}
                maxLength={MAX_MESSAGE_LENGTH}
                disabled={sending || aiDisabled}
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={aiDisabled ? 'AI generation is currently disabled.' : 'Ask about services, prices, slots, or bookings (English or සිංහල)...'}
                className="leading-relaxed"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={sending || aiDisabled || !draft.trim()}
                loading={sending}
                className="shrink-0"
                aria-label="Send message"
              >
                <SendHorizontal aria-hidden="true" className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>Press Enter to send, Shift+Enter for a new line. Proposals never execute without confirmation.</span>
              <span>{draft.length} / {MAX_MESSAGE_LENGTH}</span>
            </div>
          </form>
        </section>
      </div>
    </div>
  )
}
