import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Send, Loader2, MessageSquare, User, Bot, RefreshCw } from 'lucide-react'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'
import { cn } from '@/lib/utils'

// Agent ID from orchestrator
const AGENT_ID = "69653337ee6d749fb303cd8e"

// TypeScript interfaces from actual_test_response
interface AgentResult {
  answer: string
  sources: any[]
  confidence: number
  follow_up_suggestions: string[]
}

interface AgentResponse {
  status: "success" | "error"
  result: AgentResult
  metadata?: {
    agent_name: string
    timestamp: string
  }
}

interface Message {
  id: string
  type: 'user' | 'agent'
  content: string
  timestamp: Date
  followUpSuggestions?: string[]
  confidence?: number
  sources?: any[]
}

interface ChatSession {
  id: string
  messages: Message[]
  createdAt: Date
}

// Quick suggestion chips for empty state
const QUICK_SUGGESTIONS = [
  "How can I reset my password?",
  "What are your business hours?",
  "How do I track my order?",
  "What payment methods do you accept?"
]

// Format relative time
function formatRelativeTime(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins} min ago`
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
  return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`
}

// Simple markdown renderer for agent responses
function MarkdownText({ content }: { content: string }) {
  const lines = content.split('\n')

  return (
    <div className="space-y-2">
      {lines.map((line, i) => {
        // Bold text
        if (line.includes('**')) {
          const parts = line.split('**')
          return (
            <p key={i} className="text-sm leading-relaxed">
              {parts.map((part, j) =>
                j % 2 === 1 ? <strong key={j}>{part}</strong> : <span key={j}>{part}</span>
              )}
            </p>
          )
        }

        // List items
        if (line.trim().match(/^[-*]\s/)) {
          return (
            <li key={i} className="text-sm leading-relaxed ml-4">
              {line.replace(/^[-*]\s/, '')}
            </li>
          )
        }

        // Code blocks (inline)
        if (line.includes('`')) {
          const parts = line.split('`')
          return (
            <p key={i} className="text-sm leading-relaxed">
              {parts.map((part, j) =>
                j % 2 === 1 ? (
                  <code key={j} className="bg-gray-100 px-1.5 py-0.5 rounded text-xs font-mono">
                    {part}
                  </code>
                ) : (
                  <span key={j}>{part}</span>
                )
              )}
            </p>
          )
        }

        // Regular paragraphs
        if (line.trim()) {
          return <p key={i} className="text-sm leading-relaxed">{line}</p>
        }

        return null
      })}
    </div>
  )
}

// Typing indicator component
function TypingIndicator() {
  return (
    <div className="flex items-start gap-3">
      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
        <Bot className="w-5 h-5 text-blue-600" />
      </div>
      <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-4 py-3">
        <div className="flex gap-1">
          <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
          <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
          <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
        </div>
      </div>
    </div>
  )
}

// Message bubble component
function MessageBubble({ message }: { message: Message }) {
  const isUser = message.type === 'user'

  return (
    <div className={cn("flex items-start gap-3", isUser && "flex-row-reverse")}>
      <div className={cn(
        "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
        isUser ? "bg-blue-600" : "bg-blue-100"
      )}>
        {isUser ? (
          <User className="w-5 h-5 text-white" />
        ) : (
          <Bot className="w-5 h-5 text-blue-600" />
        )}
      </div>

      <div className={cn("flex flex-col gap-2 max-w-[80%]", isUser && "items-end")}>
        <div className={cn(
          "rounded-2xl px-4 py-3",
          isUser
            ? "bg-blue-600 text-white rounded-tr-sm"
            : "bg-gray-100 text-gray-900 rounded-tl-sm"
        )}>
          {isUser ? (
            <p className="text-sm leading-relaxed">{message.content}</p>
          ) : (
            <MarkdownText content={message.content} />
          )}
        </div>

        <div className="flex items-center gap-2 px-1">
          <span className="text-xs text-gray-500">
            {formatRelativeTime(message.timestamp)}
          </span>
          {!isUser && message.confidence !== undefined && (
            <Badge variant="secondary" className="text-xs">
              {Math.round(message.confidence * 100)}% confident
            </Badge>
          )}
        </div>

        {!isUser && message.followUpSuggestions && message.followUpSuggestions.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-1">
            {message.followUpSuggestions.map((suggestion, i) => (
              <Badge
                key={i}
                variant="outline"
                className="text-xs cursor-pointer hover:bg-blue-50 transition-colors"
                onClick={() => {
                  const input = document.querySelector('input[name="message"]') as HTMLInputElement
                  if (input) {
                    input.value = suggestion
                    input.focus()
                  }
                }}
              >
                {suggestion}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [sessionId] = useState(() => `session-${Date.now()}`)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Load chat history from localStorage on mount
  useEffect(() => {
    const savedSession = localStorage.getItem(`chat-session-${sessionId}`)
    if (savedSession) {
      try {
        const parsed: ChatSession = JSON.parse(savedSession)
        setMessages(parsed.messages.map(m => ({
          ...m,
          timestamp: new Date(m.timestamp)
        })))
      } catch (e) {
        console.error('Failed to load chat history:', e)
      }
    }
  }, [sessionId])

  // Save chat history to localStorage whenever messages change
  useEffect(() => {
    if (messages.length > 0) {
      const session: ChatSession = {
        id: sessionId,
        messages,
        createdAt: new Date()
      }
      localStorage.setItem(`chat-session-${sessionId}`, JSON.stringify(session))
    }
  }, [messages, sessionId])

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const handleSend = async (text?: string) => {
    const messageText = text || input.trim()
    if (!messageText || loading) return

    // Add user message
    const userMessage: Message = {
      id: `msg-${Date.now()}`,
      type: 'user',
      content: messageText,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      // Call agent
      const result = await callAIAgent(messageText, AGENT_ID, {
        session_id: sessionId
      })

      if (result.success && result.response.status === 'success') {
        const agentResponse = result.response as AgentResponse

        // Add agent message
        const agentMessage: Message = {
          id: `msg-${Date.now()}-agent`,
          type: 'agent',
          content: agentResponse.result.answer,
          timestamp: new Date(),
          followUpSuggestions: agentResponse.result.follow_up_suggestions,
          confidence: agentResponse.result.confidence,
          sources: agentResponse.result.sources
        }

        setMessages(prev => [...prev, agentMessage])
      } else {
        // Error message
        const errorMessage: Message = {
          id: `msg-${Date.now()}-error`,
          type: 'agent',
          content: result.error || 'Sorry, I encountered an error processing your request. Please try again.',
          timestamp: new Date()
        }

        setMessages(prev => [...prev, errorMessage])
      }
    } catch (error) {
      // Network error
      const errorMessage: Message = {
        id: `msg-${Date.now()}-error`,
        type: 'agent',
        content: 'Sorry, I am having trouble connecting. Please check your network and try again.',
        timestamp: new Date()
      }

      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleNewChat = () => {
    setMessages([])
    setInput('')
    localStorage.removeItem(`chat-session-${sessionId}`)
  }

  const handleQuickSuggestion = (suggestion: string) => {
    handleSend(suggestion)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-50">
      <div className="max-w-5xl mx-auto h-screen flex flex-col">
        {/* Header */}
        <header className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Customer Support</h1>
                <p className="text-sm text-gray-500">We're here to help</p>
              </div>
            </div>

            {messages.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleNewChat}
                className="gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                New Chat
              </Button>
            )}
          </div>
        </header>

        {/* Chat Messages Area */}
        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full px-6 py-6" ref={scrollAreaRef}>
            {messages.length === 0 ? (
              // Empty state
              <div className="flex flex-col items-center justify-center h-full max-w-2xl mx-auto text-center py-12">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center mb-6">
                  <MessageSquare className="w-10 h-10 text-blue-600" />
                </div>
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">
                  Welcome to Customer Support
                </h2>
                <p className="text-gray-600 mb-8 max-w-md">
                  Ask me anything! I can help you with account issues, orders, product information, and more.
                </p>

                <div className="w-full">
                  <p className="text-sm font-medium text-gray-700 mb-3">Quick suggestions:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {QUICK_SUGGESTIONS.map((suggestion, i) => (
                      <Card
                        key={i}
                        className="cursor-pointer hover:shadow-md hover:border-blue-300 transition-all"
                        onClick={() => handleQuickSuggestion(suggestion)}
                      >
                        <CardContent className="p-4">
                          <p className="text-sm text-gray-700 text-left">{suggestion}</p>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              // Message list
              <div className="space-y-6 max-w-3xl mx-auto">
                {messages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}

                {loading && <TypingIndicator />}

                <div ref={messagesEndRef} />
              </div>
            )}
          </ScrollArea>
        </div>

        {/* Input Section */}
        <div className="bg-white border-t border-gray-200 px-6 py-4">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Input
                  name="message"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask a question..."
                  maxLength={500}
                  disabled={loading}
                  className="min-h-[48px] resize-none rounded-xl border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                />
                <div className="flex justify-between items-center mt-1 px-1">
                  <span className="text-xs text-gray-500">
                    Press Enter to send
                  </span>
                  <span className="text-xs text-gray-400">
                    {input.length}/500
                  </span>
                </div>
              </div>

              <Button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                size="lg"
                className="rounded-xl h-[48px] px-6 bg-blue-600 hover:bg-blue-700"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
