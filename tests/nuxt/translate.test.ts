/* eslint perfectionist/sort-imports: "off" */
// to prevent error when importing '@nuxt/test-utils/runtime' before 'vitest'
// ref. #2984 chore(deps): update dependency @antfu/eslint-config to v3 by renovate[bot]
// https://github.com/elk-zone/elk/pull/2984

import type { mastodon } from 'masto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import StatusBody from '~/components/status/StatusBody.vue'

// `translate.ts` looks the Translation API up on `globalThis`, so the stub has
// to be in place before that module is evaluated — hence `vi.hoisted()`.
const { availability } = vi.hoisted(() => {
  const availability = vi.fn()
  Object.assign(globalThis, {
    Translator: { availability },
    LanguageDetector: {},
  })
  return { availability }
})

// `mountSuspended()` builds a Vue app of its own, separate from the Nuxt app
// vue-i18n is installed into, so `useI18n()` has to be stubbed for
// `getLanguageCode()`.
mockNuxtImport('useI18n', () => () => ({ locale: ref('en') }))

function makeStatus(language: string): mastodon.v1.Status {
  return {
    id: '1',
    content: '<p>Hello, world!</p>',
    language,
    emojis: [],
    mentions: [],
  } as unknown as mastodon.v1.Status
}

describe('status body with the Translation API present', () => {
  beforeEach(() => {
    availability.mockReset()
  })

  // Availability is memoised per language pair for the lifetime of the module,
  // so every test picks a language of its own to get a cold cache.

  it('renders the content when availability() rejects', async () => {
    availability.mockRejectedValue(new DOMException('Unsupported language', 'NotSupportedError'))

    const wrapper = await mountSuspended(StatusBody, { props: { status: makeStatus('de') } })
    await flushPromises()

    expect(wrapper.text()).toContain('Hello, world!')
  })

  it('renders the content when availability() throws synchronously', async () => {
    availability.mockImplementation(() => {
      throw new TypeError('Failed to read the \'sourceLanguage\' property')
    })

    const wrapper = await mountSuspended(StatusBody, { props: { status: makeStatus('fr') } })
    await flushPromises()

    expect(wrapper.text()).toContain('Hello, world!')
  })

  it('renders the content when availability() resolves', async () => {
    availability.mockResolvedValue('available')

    const wrapper = await mountSuspended(StatusBody, { props: { status: makeStatus('ja') } })
    await flushPromises()

    expect(wrapper.text()).toContain('Hello, world!')
    expect(availability).toHaveBeenCalledWith({ sourceLanguage: 'ja', targetLanguage: 'en' })
  })

  it('probes availability once per language pair', async () => {
    availability.mockResolvedValue('available')

    await mountSuspended(StatusBody, { props: { status: makeStatus('es') } })
    await mountSuspended(StatusBody, { props: { status: makeStatus('es') } })
    await flushPromises()

    expect(availability).toHaveBeenCalledTimes(1)

    await mountSuspended(StatusBody, { props: { status: makeStatus('it') } })
    await flushPromises()

    expect(availability).toHaveBeenCalledTimes(2)
  })
})
