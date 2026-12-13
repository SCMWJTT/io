# Image Objects

The IO Standard test site for [io.cynmark.app](https://io.cynmark.app). It uses Astro to build static pages from Facets deliveries. Collections, Albums, Atlas and Features share one photo viewer. The [Image Object index](https://io.cynmark.app/objects/) shows the active delivery and the placement result for each object.

The initial site builds from `fixtures/caroni/`. It uses twelve example Image Objects across all eight 0.1 types. Caroni sample photographs are by Wilmark Johnatty and were previously published in Fotografia. The bundled JPEGs are resized copies with metadata removed. The sample copy and layouts are for this demonstration. The first accepted Facets delivery replaces the sample content in the rendered site.

## Preview locally

Use Node.js 22 or newer.

```powershell
npm ci
npm run dev
```

Open the localhost URL Astro prints. Use `npm run check` for the rendering and receive tests, and `npm run build` to generate `dist/`.

To preview a **Save to folder** export on Windows, point the build at the folder containing its `manifest.json`. The build copies any delivered repository images into the preview output. R2 images need to be available at their published URLs.

```powershell
$env:IO_DELIVERY_DIR = 'C:\path\to\P-0001'
npm run build
Remove-Item Env:IO_DELIVERY_DIR
npm run preview
```

## Set up Cloudflare

### 1. Deploy the Caroni sample

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/) and choose the account that owns **cynmark.app**. Open **Workers & Pages** and copy the **Account ID** from **Account Details**. You can also use the dashboard search to find **Copy account ID**. [Cloudflare account ID instructions](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)
2. In **Account API Tokens**, choose **Create Token** and the **Edit Cloudflare Workers** template. Name the token `io-github-deploy` and scope it to the cynmark.app account. Copy the value when Cloudflare shows it. [Cloudflare token instructions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
3. In [SCMWJTT/io Actions secrets](https://github.com/SCMWJTT/io/settings/secrets/actions), choose **New repository secret** twice. Save the Account ID as `CLOUDFLARE_ACCOUNT_ID` and the token as `CLOUDFLARE_API_TOKEN`. Enter them directly in GitHub.
4. In [GitHub Actions](https://github.com/SCMWJTT/io/actions), open **Receive and deploy** and choose **Run workflow → main → Run workflow**. The first run with the secrets will create the Worker named **io** and deploy the sample. Open the deployment link from the action log or from the Worker overview. This workflow deploys directly to Cloudflare.
5. Open the home page and `/objects/` on the Worker preview address. Check for the Caroni poster and twelve sample objects. The example with an intentionally unmatched paragraph anchor is marked **Moved**.

### 2. Attach io.cynmark.app

1. In Cloudflare, go to **Workers & Pages → io → Settings → Domains & Routes**.
2. Choose **Add → Custom Domain**, enter `io.cynmark.app`, and choose **Add Custom Domain**. Cloudflare provisions DNS and TLS. [Cloudflare custom domain instructions](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. Once HTTPS is active, open [io.cynmark.app](https://io.cynmark.app/) and its [Image Object index](https://io.cynmark.app/objects/).

### 3. Connect Facets 0.12

The sample deployment is ready to review before Facets is connected. Live Facets deliveries use the existing Cynmark public image domain with the new `io/` prefix.

1. In Facets **Settings → Sites**, add a site named **Image Objects** with key **io**, address **https://io.cynmark.app**, repository **SCMWJTT/io**, and branch **main**. Turn on **Send Image Objects** for this destination.
2. Create a GitHub fine-grained token for **SCMWJTT/io** with **Contents** and **Actions** read/write and **Checks** read-only. GitHub includes **Metadata** read access. Save the token in the new Facets site and choose **Test connection**.
3. Set the Facets image store to **R2**. Use bucket **cynmark-images**, site folder **io**, and public image base **https://img.cynmark.app/io**. Image sizes may use the Facets Standard preset. Use an R2 Object Read & Write credential scoped to the bucket and enter it directly in Facets. The deploy credential in GitHub is for the Worker, while the R2 credential in Facets uploads the photographs.
4. Select one publication-ready Collection for the IO destination, mark its Image Objects **Ready**, and publish. GitHub Actions validates the incoming snapshot and its new R2 images, builds Astro, records the accepted delivery, and deploys the Worker.
5. Compare the Facets Publish ID with the ID on [the live Image Object index](https://io.cynmark.app/objects/). Test an anchored inset, change only one crop where a photo is reused, then delete an IO and republish to confirm the full snapshot replaces the previous objects.

## Delivery and recovery

- The site accepts `facets-export/1`, Web Content Standard 1.6 and IO Standard 0.1 through 0.4 via `incoming/<Publish ID>/`. It reads Collections and Stories from `series.json`, Photos from `photos.json`, Albums from `facets.json`, and published Feature articles from `features.json` and their packages. Photo placement, captions, basic Feature photo directives, Collection and Album links, and maps render from the delivered data.
- IO Standard 0.2 adds styling for Gallery Posters and on-image Full-width captions, plus arrows, ellipses, freehand lines, colours and photo labels for Annotated Details. Existing 0.1 deliveries can still be built and deployed.
- IO Standard 0.3 adds authored text boxes and translucent panels. IO Standard 0.4 adds Map Groups, Story Icons, Story Bars and Comparison Pairs, plus links from Map Insets and Atlas Stories to Map Groups.
- The Features renderer covers plain editorial text and the common photo, gallery, Collection, Album and map embeds. The extended Feature Standard media and illustration treatments can be added as examples arrive.
- To temporarily clear the live editorial pages, set `siteCleared: true` in the active `content/manifest.json`. Keep the rest of the snapshot and its ledger so Facets can prepare its next delivery. The next accepted delivery replaces that manifest and becomes visible automatically.
- If Cloudflare deploy fails after GitHub accepts a delivery, the previous Worker version remains live. Correct the deployment error, then run **Receive and deploy** again from `main`. The IO index shows which delivery is actually being served.
- Use **Roll back** in GitHub Actions, or the Facets rollback control, with an earlier accepted Publish ID to restore that snapshot as a new delivery. Images need to remain present in R2.
- The Atlas uses Leaflet with OpenStreetMap attribution. Its photograph list also works when tiles cannot load.
