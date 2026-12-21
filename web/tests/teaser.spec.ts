import { test, expect } from '@playwright/test'

test('the splash opens with the photo and keeps the origin story off the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'What were you two laughing about?',
  )
  // The first phone screen says what LifeStory is and gives one next step.
  await expect(
    page.getByText('LifeStory is a private photo album for your family', {
      exact: false,
    }),
  ).toBeInViewport()
  const hero = page.locator('.pitch')
  await expect(hero.getByRole('link', { name: 'Try the demo' })).toHaveClass(
    /button primary/,
  )
  await expect(
    hero.getByRole('link', { name: 'Try the demo' }),
  ).toHaveAttribute('href', '/demo')
  await expect(
    hero.getByRole('link', { name: 'Join the waitlist' }),
  ).toHaveAttribute('href', '#waitlist')
  await expect(page.locator('.pitch .album-purpose').first()).toContainText(
    'farewell for a colleague',
  )
  await expect(
    page.getByRole('heading', {
      name: 'Hear when you can start your own album',
    }),
  ).toBeVisible()
  await expect(page.getByText(/email you a link/).first()).toBeVisible()
  await expect(page.getByText(/Signing up is optional/)).toBeVisible()
  await expect(
    page.locator('footer').getByRole('link', { name: 'Digital Rain' }),
  ).toHaveAttribute('href', 'https://digitalrain.dev')
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
    'href',
    '/album',
  )
  await expect(page.locator('body')).not.toContainText(
    /Get a demo link|Open album|Turn the photo over|organising/,
  )
  // Who can see an album and how to leave are on the page, not only in a pop-up.
  await expect(page.locator('.trust')).toContainText(
    'Only album members can see the whole album',
  )
  await expect(page.locator('.trust')).toContainText('one photo')
  await expect(
    page
      .locator('.trust')
      .getByRole('link', { name: 'Read the privacy notice' }),
  ).toHaveAttribute('href', '/privacy')
  await expect(
    page.locator('.trust').getByRole('link', { name: 'contact the host' }),
  ).toHaveAttribute('href', '/privacy#owner')
  await expect(page.getByRole('link', { name: 'Digital Rain' })).toHaveCount(1)
  await expect(page.locator('.family-invitation .button')).not.toHaveClass(
    /primary/,
  )
  await expect(page.locator('body')).not.toContainText(
    /I started LifeStory|my personal story/i,
  )
  await expect(page.locator('.byline, .signature')).toHaveCount(0)
  await expect(
    page.getByRole('link', { name: 'About LifeStory' }),
  ).toHaveAttribute('href', '/about')
  await expect(page.locator('footer a[href="/privacy#owner"]')).toHaveAttribute(
    'href',
    '/privacy#owner',
  )
  await expect(page.getByText(/Ah Ling’s family is fictional/)).toBeInViewport()
  await expect(page.locator('.splash-play')).toBeInViewport({ ratio: 1 })
  await expect(
    page.getByRole('button', { name: 'Copy local link' }),
  ).toHaveCount(1)
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    /Seven Minutes Fast/,
  )
  await expect(
    page.getByRole('link', { name: 'See how a farewell works' }),
  ).toHaveAttribute('href', '/about')
  await expect(page.locator('main')).toContainText('colleague')
})

test('the waitlist link on a small phone lands on the signup form', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  await page.getByRole('link', { name: 'Join the waitlist' }).click()
  await expect(
    page.getByRole('textbox', { name: 'Your email address' }),
  ).toBeInViewport()
  await expect(
    page.getByRole('button', { name: 'Join the waitlist' }),
  ).toBeInViewport()
})

test('the waitlist page explains itself to someone without an email link', async ({
  page,
}) => {
  await page.goto('/signup')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Confirm or leave the waitlist',
  )
  await expect(page.locator('main')).toContainText(
    'link in your LifeStory email',
  )
  await expect(
    page.getByRole('link', { name: 'Join the waitlist' }),
  ).toHaveAttribute('href', '/#waitlist')
  await expect(
    page.getByRole('link', { name: 'Try the demo' }),
  ).toHaveAttribute('href', '/demo')
})

test('the privacy notice has its own page with a host-specific canonical URL', async ({
  page,
  request,
}) => {
  const response = await page.goto('/privacy')
  expect(response?.status()).toBe(200)
  expect(response?.headers()['x-robots-tag']).toBeUndefined()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    process.env.LIFESTORY_ORIGIN + '/privacy',
  )
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy')
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
    'href',
    '/album',
  )
  for (const question of [
    'Who can see my album?',
    'What happens to my recordings?',
    'Where is my album kept?',
    'Do you use AI on my album?',
    'What if we stop using LifeStory?',
    'Can I remove something?',
  ])
    await expect(
      page.getByRole('heading', { level: 2, name: question }),
    ).toBeVisible()
  await expect(page.getByText(/chooses where files/)).toBeVisible()
  await expect(page.getByText(/train AI/)).toBeVisible()
  await expect(page.getByText(/In a family album/)).toBeVisible()
  await page.getByText('Sharing links', { exact: true }).click()
  const sharing = page.locator('details[open]')
  await expect(sharing).toContainText('album’s name')
  await expect(sharing).toContainText('date and place')
  await expect(sharing).toContainText('tagged person')
  await expect(sharing).toContainText('one reply')
  await page.getByText('Sharing links', { exact: true }).click()
  await expect(
    page.getByRole('link', { name: 'How albums work' }),
  ).toHaveAttribute('href', '/about')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({
    path: test.info().outputPath('privacy-390.png'),
    fullPage: true,
  })
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).toContain(
    '<loc>' + process.env.LIFESTORY_ORIGIN + '/privacy</loc>',
  )
})

test('a shared film explains the album before asking the recipient to share', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#film')
  const title = page.getByRole('heading', { level: 1 })
  const demo = page
    .locator('.pitch')
    .getByRole('link', { name: 'Try the demo' })
  const play = page.getByRole('button', { name: /Play Seven Minutes Fast/ })
  await expect(title).toHaveText('Could we do this for our family?')
  await expect(
    page.getByRole('link', { name: 'LifeStory', exact: true }),
  ).toBeInViewport()
  await expect(
    page.locator('.pitch').getByText(/Ah Ling’s sample album/),
  ).toBeInViewport()
  await expect(demo).toBeInViewport()
  await expect(demo).toHaveAttribute('href', '/demo')
  await expect(
    page.getByRole('button', { name: 'Copy local link' }),
  ).not.toBeInViewport()
  await expect(page.locator('.splash-play')).toBeInViewport({ ratio: 1 })
  await play.click()
  const film = page.getByRole('dialog')
  await expect(
    film.getByRole('link', { name: /Try the album demo/ }),
  ).toHaveAttribute('href', '/demo')
  await film.locator('summary').click()
  await expect(film.getByText(/Morning, Ah Ling/).first()).toBeVisible()
  await expect(film.locator('p[lang="yue-Hant"]').last()).toHaveText(
    '阿玲，早晨呀。係老豆呀。',
  )
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('link', { name: 'About', exact: true }),
  ).toHaveAttribute('href', '/about')
  await page.getByRole('link', { name: 'LifeStory', exact: true }).click()
  await expect(title).toHaveText('What were you two laughing about?')
  await page.goBack()
  await expect(title).toHaveText('Could we do this for our family?')
  await demo.click()
  await expect(page).toHaveURL(/\/access$/)
  await expect(page.getByText(/family’s real voices/)).toBeVisible()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByRole('link', { name: /without email/ }).click()
  await expect(page.locator('#play')).toBeVisible()
})

test.describe('mobile Privacy', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 667 },
  })

  test('opening, reading and closing the notice keeps the footer in place', async ({
    page,
  }) => {
    const trigger = page.getByRole('button', { name: 'Privacy', exact: true })
    const notice = page.getByRole('dialog', { name: 'Privacy' })
    const close = notice.getByRole('button', { name: 'Close' })
    const scroll = () => page.evaluate(() => window.scrollY)
    for (const path of ['/', '/#join', '/#film']) {
      await page.goto(path)
      await page.evaluate(async () => {
        await document.fonts.ready
        window.scrollTo(0, document.documentElement.scrollHeight)
      })
      await expect(trigger).toBeInViewport()
      const atFooter = await scroll()
      expect(atFooter).toBeGreaterThan(0)
      await trigger.tap()
      await expect(notice).toBeInViewport({ ratio: 1 })
      expect(await scroll()).toBe(atFooter)
      await expect(notice.getByText('Who can see my album?')).toBeInViewport({
        timeout: 2000,
      })
      await notice.evaluate((el) => el.scrollTo(0, el.scrollHeight))
      await expect(notice.getByRole('link')).toBeInViewport()
      await expect(close).toBeInViewport({ ratio: 1, timeout: 2000 })
      await close.tap()
      await expect(notice).toHaveCount(0)
      expect(await scroll()).toBe(atFooter)
      await expect(trigger).toBeInViewport()
    }
  })

  test('the main answers and contact stay readable without opening the service list', async ({
    page,
  }) => {
    await page.goto('/')
    const privacy = page.getByRole('button', { name: 'Privacy', exact: true })
    await privacy.tap()
    const panel = page.getByRole('dialog', { name: 'Privacy' })
    const services = panel.locator('details').last()
    const toggle = services.locator('summary')
    await expect(toggle).toHaveText('Services we use', { timeout: 2000 })
    await expect(panel.getByText(/within seven days/)).toContainText(
      'The album has no set end date.',
    )
    await expect(
      panel.getByText('What happens to my recordings?'),
    ).toBeVisible()
    await expect(panel.getByText('Can I remove something?')).toBeVisible()
    await expect(panel.getByText(/delete the message/i)).toBeVisible()
    await expect(
      panel.getByRole('link', { name: 'How albums work' }),
    ).toBeVisible()
    const providers = ['PostgreSQL', 'Cloudflare R2', 'Resend']
    for (const name of providers) {
      await expect(panel.getByText(name, { exact: true })).toBeHidden()
    }
    expect(await panel.innerText()).not.toMatch(new RegExp(providers.join('|')))
    await toggle.tap()
    await expect(services).toHaveJSProperty('open', true)
    for (const name of providers)
      await expect(services.getByText(name, { exact: true })).toBeVisible()
    await expect(
      services.getByText('PostgreSQL', { exact: true }),
    ).toBeInViewport({
      timeout: 2000,
    })
    await expect(panel.getByRole('button', { name: 'Close' })).toBeInViewport()
    await panel.getByRole('button', { name: 'Close' }).tap()
    await privacy.tap()
    await expect(services).toHaveJSProperty('open', false)
    await panel.getByText('Sharing links', { exact: true }).tap()
    await expect(panel.getByText(/one reply/i)).toBeVisible()
    await panel.getByText('Demo and waitlist', { exact: true }).tap()
    await expect(panel.getByText(/End demo/)).toBeVisible()
    await expect(services).toHaveJSProperty('open', false)
    expect(await panel.innerText()).not.toMatch(new RegExp(providers.join('|')))
  })
})

test('public splash has a responsive signup form and a fictional photo only', async ({
  page,
}, info) => {
  const errors: string[] = []
  const media: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.url().includes('/api/media') || r.url().includes('/api/album'))
      media.push(r.url())
  })
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: 'Join the waitlist' }),
  ).toBeVisible()
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [960, 768],
    [768, 1024],
    [390, 844],
    [320, 675],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((i) => i.decode()))
    })
    const logo = await page.locator('.splash-head .brand').boundingBox()
    expect(logo?.height).toBeLessThanOrEqual(40)
    await page.screenshot({
      path: info.outputPath('splash-' + width + '.png'),
      fullPage: true,
    })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  await page
    .getByRole('button', { name: 'Read Ah Ling’s answer', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Back to the photo', exact: true }),
  ).toBeVisible()
  await page
    .locator('.turn')
    .evaluate((el) =>
      Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
    )
  await expect(
    page.getByText('Why was the clock seven minutes fast?'),
  ).toBeVisible()
  await page.screenshot({
    path: info.outputPath('splash-turned.png'),
    fullPage: true,
  })
  const privacy = page.getByRole('button', { name: 'Privacy', exact: true })
  await privacy.press('Enter')
  const panel = page.getByRole('dialog', { name: 'Privacy' })
  await panel.getByText('Services we use', { exact: true }).press('Space')
  await expect(panel.getByText('Cloudflare R2', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(privacy).toBeFocused({ timeout: 2000 })
  await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
    'href',
    '/album',
  )
  expect(media).toEqual([])
  expect(errors).toEqual([])
})

test('the film loads only on request, selects the correct orientation and offers public sharing', async ({
  page,
}, info) => {
  // Exercise the clipboard fallback without invoking the operating system share sheet.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    let stored = ''
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          stored = text
        },
        readText: async () => stored,
      },
    })
  })
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('.mp4')) requests.push(r.url())
  })
  for (const [width, height, src] of [
    [1366, 768, 'film.mp4'],
    [390, 844, 'portrait.mp4'],
  ] as const) {
    await page.setViewportSize({ width, height })
    const before = requests.length
    await page.goto('/')
    await expect(
      page.getByRole('link', { name: 'Hear Ah Ling’s voice notes' }),
    ).toHaveAttribute('href', '/preview/blue.html')
    expect(requests).toHaveLength(before)
    await page.getByRole('button', { name: /Play Seven Minutes Fast/ }).click()
    await page.waitForFunction(() => {
      const v = document.querySelector('video')
      return v && v.currentTime > 0.1
    })
    const media = await page.locator('video').evaluate((v) => ({
      url: (v as HTMLVideoElement).currentSrc,
      duration: (v as HTMLVideoElement).duration,
    }))
    expect(media.url.endsWith('/' + src)).toBe(true)
    expect(media.duration).toBeCloseTo(41.5, 1)
    await page.screenshot({ path: info.outputPath('film-' + width + '.png') })
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Copy local link' })
      .click()
    await expect(page.getByRole('dialog')).toContainText('Link copied')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      process.env.LIFESTORY_ORIGIN + '/#film',
    )
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Privacy', exact: true }).click()
    await expect(
      page.getByRole('dialog').getByRole('link', { name: /How albums work/ }),
    ).toHaveAttribute('href', '/about')
    await page.keyboard.press('Escape')
  }
})
