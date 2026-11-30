# Water Balloon Launcher Project Website

A responsive, static project-presentation website designed for deployment on Render as a Static Site. It includes an overview, conceptual illustration, non-operational visual controls, a shared video area, and a shared photo gallery.

The visual model is an explanatory illustration only. It is not a fabrication plan and does not calculate or optimize projectile-launch performance.

## 1. Preview locally

Open `index.html` in a browser. The presentation and visual controls work without a backend. Shared uploads require the Supabase setup below.

## 2. Connect shared media storage (Supabase)

1. Create a Supabase project at https://supabase.com/.
2. In **Project Settings → API**, copy the Project URL and the `anon` / publishable key.
3. In the Supabase dashboard, create a Storage bucket named `project-media`.
4. Set the bucket to **Public** so visitors can view uploaded photos and the shared video.
5. Open `config.js` and replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_ANON_PUBLIC_KEY`. Keep the bucket name `project-media` unless you also change the bucket in Supabase.

### Storage access policies

The website uses Supabase Auth for administrator sign-in. Do not leave the bucket writable by anonymous visitors. Configure Storage policies so:
- Public visitors can SELECT / read objects in `project-media`.
- Authenticated administrator accounts can INSERT, UPDATE, and DELETE objects.
- Only accounts you control should be able to sign in. Disable public sign-ups in Supabase Authentication settings and create the administrator account yourself.

A simple way to manage access is to use Supabase Dashboard → Storage → Policies and create policies for the `project-media` bucket. For example, the read policy can allow `SELECT` to `anon` and `authenticated`; write and delete policies should allow only `authenticated`. If you need stronger controls, restrict writes to a dedicated administrator role or a specific user UUID in the policy expression. Never put a Supabase service-role key in `config.js` or any browser code.

The app presents one shared video slot: uploading a new video removes the previous video first. Gallery images are shared by every visitor. The signed-in administrator can delete them.

## 3. Deploy to Render from GitHub

1. Upload the contents of this folder to your GitHub repository (or upload the ZIP contents).
2. In Render, choose **New → Static Site** and connect the repository.
3. Set **Build Command** to blank (or `echo "Static site"`).
4. Set **Publish Directory** to `.` if the files are in the repository root. If they are in a subfolder, use that folder name.
5. Deploy.

After deployment, the site is public. Anyone can view the shared media; only the administrator account can upload, replace, or delete it.

## 4. Customize

- Edit text and section labels in `index.html`.
- Change colors, spacing, and typography in `styles.css`.
- Replace the abstract SVG illustration in `index.html` if you have a project-approved visual.
- Update the footer year and project name as needed.

## Notes

- This is a front-end starter project. Supabase setup and secure Storage policies are required for shared uploads.
- Large video uploads may require adjusting Supabase Storage limits or using a video hosting service.
- Do not share administrator credentials or use a service-role key in client-side code.
