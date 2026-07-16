import { expect, test } from '@playwright/test'

test.describe('critical local-first notebook journey', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./')
    await page.evaluate(async () => {
      const databases = await indexedDB.databases()
      await Promise.all(
        databases
          .map((database) => database.name)
          .filter((name): name is string => Boolean(name))
          .map(
            (name) =>
              new Promise<void>((resolve) => {
                const request = indexedDB.deleteDatabase(name)
                request.onsuccess = () => resolve()
                request.onerror = () => resolve()
                request.onblocked = () => resolve()
              }),
          ),
      )
    })
    await page.reload()
  })

  test('places text and ink, preserves page identity, reloads, and restores a backup', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^new book$/i }).click()
    await page.getByLabel('Book title').fill('My Journal')
    await page.getByRole('button', { name: /^create book$/i }).click()

    await expect(page.getByLabel('Book title')).toHaveValue('My Journal')
    await expect(page.getByLabel(/^page 1 of 1$/i)).toBeVisible()

    await page.getByRole('button', { name: /text tool/i }).click()
    const surface = page.getByTestId('page-surface')
    const paperBox = await surface.boundingBox()
    expect(paperBox).not.toBeNull()
    if (!paperBox) return

    const placement = { x: paperBox.width * 0.47, y: paperBox.height * 0.45 }
    await surface.dblclick({ position: placement })
    const editor = page.locator('textarea[data-text-editor="true"]')
    await expect(editor).toBeFocused()
    await editor.fill('This text belongs in the middle.')
    await editor.press('Escape')

    const placedText = surface.getByText('This text belongs in the middle.')
    await expect(placedText).toBeVisible()
    const textBox = await placedText.boundingBox()
    expect(textBox).not.toBeNull()
    if (!textBox) return
    expect(Math.abs(textBox.x - (paperBox.x + placement.x))).toBeLessThan(35)
    expect(Math.abs(textBox.y - (paperBox.y + placement.y))).toBeLessThan(35)

    await page.getByRole('button', { name: /pen tool/i }).click()
    await page.getByRole('button', { name: /blue ink/i }).click()
    await page.mouse.move(paperBox.x + paperBox.width * 0.32, paperBox.y + paperBox.height * 0.58)
    await page.mouse.down()
    await page.mouse.move(paperBox.x + paperBox.width * 0.68, paperBox.y + paperBox.height * 0.61, {
      steps: 10,
    })
    await page.mouse.up()

    await page.getByRole('button', { name: /pencil tool/i }).click()
    await page.mouse.move(paperBox.x + paperBox.width * 0.35, paperBox.y + paperBox.height * 0.66)
    await page.mouse.down()
    await page.mouse.move(paperBox.x + paperBox.width * 0.62, paperBox.y + paperBox.height * 0.7, {
      steps: 9,
    })
    await page.mouse.up()
    await expect(surface.locator('[data-stroke-tool="pen"]')).toHaveCount(1)
    await expect(surface.locator('[data-stroke-tool="pencil"]')).toHaveCount(1)

    await page.getByRole('button', { name: /pale yellow paper/i }).click()
    await page.getByRole('button', { name: /lined paper/i }).click()
    await expect(surface).toHaveAttribute('data-paper-color', 'yellow')
    await expect(surface).toHaveAttribute('data-ruling', 'lined')
    await expect(placedText).toBeVisible()
    await expect(surface.locator('[data-stroke-tool]')).toHaveCount(2)

    await page.getByRole('button', { name: /insert page before/i }).click()
    await expect(page.getByLabel(/^page 2 of 2$/i)).toBeVisible()
    await expect(surface.getByText('This text belongs in the middle.')).toBeVisible()
    await expect(surface.locator('[data-stroke-tool]')).toHaveCount(2)

    await page.getByRole('button', { name: /previous page/i }).click()
    await expect(page.getByLabel(/^page 1 of 2$/i)).toBeVisible()
    await expect(surface.getByText('This text belongs in the middle.')).toHaveCount(0)
    await page.getByRole('button', { name: /next page/i }).click()
    await page.reload()
    await expect(page.getByLabel('Book title')).toHaveValue('My Journal')
    await expect(page.getByLabel(/^page 2 of 2$/i)).toBeVisible()
    await expect(surface.getByText('This text belongs in the middle.')).toBeVisible()
    await expect(surface).toHaveAttribute('data-paper-color', 'yellow')
    await expect(surface).toHaveAttribute('data-ruling', 'lined')
    await expect(surface.locator('[data-stroke-tool]')).toHaveCount(2)

    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: /export backup/i }).click()
    const download = await downloadPromise
    const backupPath = await download.path()
    expect(backupPath).toBeTruthy()
    if (!backupPath) return

    await page.getByRole('button', { name: /back to library/i }).click()
    const chooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /import backup/i }).click()
    const chooser = await chooserPromise
    await chooser.setFiles(backupPath)
    await expect(page.getByText(/My Journal \(Imported\)/i)).toBeVisible()

    await page.getByRole('button', { name: /open My Journal \(Imported\)/i }).click()
    await expect(page.getByLabel(/^page 2 of 2$/i)).toBeVisible()
    await expect(surface.getByText('This text belongs in the middle.')).toBeVisible()
    await expect(surface.locator('[data-stroke-tool]')).toHaveCount(2)
  })
})
