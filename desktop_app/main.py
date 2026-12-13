import os
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
from urllib.parse import urlparse
from uuid import uuid4

from dotenv import load_dotenv
from supabase import Client, create_client
from PIL import Image, ImageTk


load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env'))

SUPABASE_URL = os.getenv('VITE_SUPABASE_URL') or os.getenv('SUPABASE_URL')
SUPABASE_ANON_KEY = os.getenv('VITE_SUPABASE_ANON_KEY') or os.getenv('SUPABASE_ANON_KEY')
DEFAULT_ADMIN_EMAIL = os.getenv('VITE_ADMIN_EMAIL') or os.getenv('ADMIN_EMAIL') or ''

CATEGORIES = (
    'Technology', 'Design', 'Business', 'Education',
    'Entertainment', 'Community', 'Productivity', 'Other'
)


class SupabaseService:
    def __init__(self):
        if not SUPABASE_URL or not SUPABASE_ANON_KEY:
            raise RuntimeError('Supabase URL or anon key is missing from .env')
        self.client: Client = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)

    def sign_in(self, email: str, password: str):
        response = self.client.auth.sign_in_with_password({'email': email, 'password': password})
        if not response.user:
            raise RuntimeError('Invalid administrator credentials.')
        return response

    def sign_out(self):
        self.client.auth.sign_out()

    def is_admin(self) -> bool:
        user = self.client.auth.get_user()
        user_id = getattr(user, 'user', None)
        if not user_id:
            return False
        user_id = getattr(user_id, 'id', None)
        if not user_id:
            return False

        response = self.client.table('app_admins').select('user_id').eq('user_id', user_id).execute()
        return bool(response.data)

    def list_websites(self):
        response = (
            self.client.table('websites')
            .select('*')
            .order('created_at', desc=True)
            .execute()
        )
        return response.data or []

    def add_website(self, website: dict):
        response = self.client.table('websites').insert(website).execute()
        return response.data

    def update_website(self, website_id: str, changes: dict):
        return self.client.table('websites').update(changes).eq('id', website_id).execute()

    def approve_website(self, website_id: str):
        return self.update_website(website_id, {'is_approved': True})

    def delete_website(self, website_id: str):
        return self.client.table('websites').delete().eq('id', website_id).execute()

    def upload_logo(self, file_path: str) -> str:
        if not os.path.isfile(file_path):
            raise RuntimeError('Selected logo file does not exist.')
        size = os.path.getsize(file_path)
        if size > 5 * 1024 * 1024:
            raise RuntimeError('Logo must be 5 MB or smaller.')

        ext = os.path.splitext(file_path)[1].lower()
        mime_types = {
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.webp': 'image/webp',
        }
        content_type = mime_types.get(ext)
        if not content_type:
            raise RuntimeError('Logo must be PNG, JPG, or WEBP.')

        user = self.client.auth.get_user()
        auth_user = getattr(user, 'user', None)
        user_id = getattr(auth_user, 'id', None)
        if not user_id:
            raise RuntimeError('Administrator session is unavailable.')

        storage_name = f"{user_id}/{uuid4().hex}{ext}"
        with open(file_path, 'rb') as logo:
            self.client.storage.from_('website-logos').upload(
                storage_name,
                logo.read(),
                file_options={'content-type': content_type, 'upsert': 'false'},
            )

        return self.client.storage.from_('website-logos').get_public_url(storage_name)

    def delete_logo(self, logo_url: str):
        marker = '/website-logos/'
        if not logo_url or marker not in logo_url:
            return
        storage_name = logo_url.split(marker, 1)[1].split('?', 1)[0]
        self.client.storage.from_('website-logos').remove([storage_name])

    def count_users(self) -> int:
        response = self.client.table('hub_profiles').select('id', count='exact').execute()
        if response.count is not None:
            return response.count
        return len(response.data or [])


class WebsiteDialog(tk.Toplevel):
    def __init__(self, parent, title: str, website: dict | None = None):
        super().__init__(parent)
        self.title(title)
        self.resizable(False, False)
        self.grab_set()
        self.result = None
        self.logo_path = None

        body = ttk.Frame(self, padding=24)
        body.grid(row=0, column=0, sticky='nsew')

        self.name_var = tk.StringVar(value=website.get('name', '') if website else '')
        self.url_var = tk.StringVar(value=website.get('url', '') if website else '')
        self.category_var = tk.StringVar(value=website.get('category', 'Technology') if website else 'Technology')
        self.description_var = tk.StringVar()

        ttk.Label(body, text='Website Name').grid(row=0, column=0, sticky='w', pady=(0, 5))
        ttk.Entry(body, textvariable=self.name_var, width=46).grid(row=1, column=0, sticky='ew')

        ttk.Label(body, text='Website URL').grid(row=2, column=0, sticky='w', pady=(12, 5))
        ttk.Entry(body, textvariable=self.url_var, width=46).grid(row=3, column=0, sticky='ew')

        ttk.Label(body, text='Category').grid(row=4, column=0, sticky='w', pady=(12, 5))
        ttk.Combobox(body, textvariable=self.category_var, values=CATEGORIES, state='readonly', width=43).grid(row=5, column=0, sticky='ew')

        ttk.Label(body, text='Description').grid(row=6, column=0, sticky='w', pady=(12, 5))
        self.description_text = tk.Text(body, width=44, height=6, wrap='word')
        self.description_text.grid(row=7, column=0, sticky='ew')
        if website:
            self.description_text.insert('1.0', website.get('description', ''))

        ttk.Button(body, text='Choose Logo', command=self.choose_logo).grid(row=8, column=0, sticky='w', pady=(16, 0))
        self.logo_label = ttk.Label(body, text='No logo selected')
        self.logo_label.grid(row=9, column=0, sticky='w', pady=(6, 0))

        actions = ttk.Frame(body)
        actions.grid(row=10, column=0, sticky='e', pady=(18, 0))
        ttk.Button(actions, text='Cancel', command=self.destroy).grid(row=0, column=0, padx=(0, 8))
        ttk.Button(actions, text='Save', command=self.save).grid(row=0, column=1)

        self.bind('<Escape>', lambda _event: self.destroy())
        self.update_idletasks()
        x = parent.winfo_rootx() + (parent.winfo_width() - self.winfo_width()) // 2
        y = parent.winfo_rooty() + (parent.winfo_height() - self.winfo_height()) // 2
        self.geometry(f'+{max(0, x)}+{max(0, y)}')

    def choose_logo(self):
        path = filedialog.askopenfilename(
            parent=self,
            title='Choose website logo',
            filetypes=[('Images', '*.png *.jpg *.jpeg *.webp')],
        )
        if path:
            self.logo_path = path
            self.logo_label.configure(text=os.path.basename(path))

    def save(self):
        name = self.name_var.get().strip()
        url = self.url_var.get().strip()
        description = self.description_text.get('1.0', 'end').strip()

        if len(name) < 2:
            messagebox.showwarning('Validation', 'Website name must contain at least 2 characters.', parent=self)
            return
        if len(description) > 1000:
            messagebox.showwarning('Validation', 'Description must be 1000 characters or fewer.', parent=self)
            return

        parsed = urlparse(url)
        if parsed.scheme not in ('http', 'https') or not parsed.netloc:
            messagebox.showwarning('Validation', 'Enter a valid HTTP or HTTPS URL.', parent=self)
            return

        self.result = {
            'name': name,
            'url': url,
            'description': description,
            'category': self.category_var.get(),
            'logo_path': self.logo_path,
        }
        self.destroy()


class ProxiiAdminApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title('Proxii HUB — Administrator')
        self.geometry('1120x720')
        self.minsize(900, 620)
        self.configure(bg='#020617')

        self.service = SupabaseService()
        self.websites = []
        self.brand_logo = None
        self.brand_logo_small = None

        self.configure_styles()
        self.load_brand_assets()
        self.show_login()

    def configure_styles(self):
        style = ttk.Style(self)
        style.theme_use('clam')

        style.configure('.', background='#020617', foreground='#e2e8f0', font=('Segoe UI', 10))
        style.configure('TFrame', background='#020617')
        style.configure('Card.TFrame', background='#0f172a', borderwidth=1, relief='flat')
        style.configure('TLabel', background='#020617', foreground='#cbd5e1')
        style.configure('Title.TLabel', font=('Segoe UI', 24, 'bold'), foreground='#ffffff', background='#0f172a')
        style.configure('Muted.TLabel', foreground='#94a3b8', background='#0f172a')

        style.configure('TButton', padding=(14, 9), background='#1e293b', foreground='#f8fafc', borderwidth=1, relief='flat', font=('Segoe UI', 9, 'bold'))
        style.map('TButton', background=[('active', '#334155'), ('pressed', '#475569')], foreground=[('active', '#ffffff')])
        style.configure('Primary.TButton', padding=(14, 9), background='#4f46e5', foreground='#ffffff', borderwidth=0)
        style.map('Primary.TButton', background=[('active', '#6366f1'), ('pressed', '#4338ca')])
        style.configure('Danger.TButton', padding=(14, 9), background='#3f1d2d', foreground='#fda4af', borderwidth=1)
        style.map('Danger.TButton', background=[('active', '#7f1d1d'), ('pressed', '#991b1b')], foreground=[('active', '#ffffff')])
        style.configure('Success.TButton', padding=(14, 9), background='#065f46', foreground='#d1fae5', borderwidth=0)
        style.map('Success.TButton', background=[('active', '#047857'), ('pressed', '#064e3b')])

        style.configure('TEntry', fieldbackground='#111827', foreground='#ffffff', bordercolor='#334155', insertcolor='#ffffff', padding=8)
        style.map('TEntry', bordercolor=[('focus', '#6366f1')])

        style.configure('TNotebook', background='#020617', borderwidth=0)
        style.configure('TNotebook.Tab', background='#111827', foreground='#94a3b8', padding=(18, 12), borderwidth=0, font=('Segoe UI', 10, 'bold'))
        style.map('TNotebook.Tab', background=[('selected', '#4f46e5'), ('active', '#1e293b')], foreground=[('selected', '#ffffff'), ('active', '#e2e8f0')])

        style.configure('Treeview', background='#0f172a', foreground='#e2e8f0', fieldbackground='#0f172a', rowheight=42, borderwidth=0, font=('Segoe UI', 9))
        style.configure('Treeview.Heading', background='#1e293b', foreground='#cbd5e1', relief='flat', font=('Segoe UI', 9, 'bold'), padding=(10, 10))
        style.map('Treeview', background=[('selected', '#3730a3')], foreground=[('selected', '#ffffff')])

    def clear_window(self):
        for child in self.winfo_children():
            child.destroy()

    def show_login(self):
        self.clear_window()
        card = ttk.Frame(self, style='Card.TFrame', padding=36)
        card.place(relx=.5, rely=.5, anchor='center', width=430)

        brand_row = ttk.Frame(card, style='Card.TFrame')
        brand_row.grid(row=0, column=0, sticky='w', pady=(0, 18))
        if self.brand_logo:
            ttk.Label(brand_row, image=self.brand_logo, background='#0f172a').pack(side='left', padx=(0, 12))
        ttk.Label(brand_row, text='PROXII HUB', style='Title.TLabel').pack(side='left')

        ttk.Label(card, text='Administrator sign in', style='Muted.TLabel', background='#0f172a').grid(row=1, column=0, sticky='w', pady=(0, 24))

        ttk.Label(card, text='Email', background='#0f172a').grid(row=2, column=0, sticky='w', pady=(0, 6))
        email = ttk.Entry(card)
        email.insert(0, DEFAULT_ADMIN_EMAIL)
        email.grid(row=3, column=0, sticky='ew')

        ttk.Label(card, text='Password', background='#0f172a').grid(row=4, column=0, sticky='w', pady=(16, 6))
        password = ttk.Entry(card, show='•')
        password.grid(row=5, column=0, sticky='ew')

        status = ttk.Label(card, text='', style='Muted.TLabel', background='#0f172a')
        status.grid(row=6, column=0, sticky='w', pady=(14, 0))

        def login(event=None):
            status.configure(text='Signing in...')
            self.update_idletasks()
            try:
                self.service.sign_in(email.get().strip(), password.get())
                if not self.service.is_admin():
                    self.service.sign_out()
                    status.configure(text='This account is not authorized for administration.')
                    return
                self.show_dashboard()
            except Exception as exc:
                status.configure(text=str(exc))

        ttk.Button(card, text='Enter Dashboard', style='Primary.TButton', command=login).grid(row=7, column=0, sticky='ew', pady=(20, 0))
        password.bind('<Return>', login)
        email.bind('<Return>', lambda _event: password.focus_set())
        card.columnconfigure(0, weight=1)

    def show_dashboard(self):
        self.clear_window()

        header = ttk.Frame(self, padding=(24, 16))
        header.pack(fill='x')
        brand = ttk.Frame(header)
        brand.pack(side='left')
        if self.brand_logo_small:
            ttk.Label(brand, image=self.brand_logo_small).pack(side='left', padx=(0, 10))
        title = ttk.Label(brand, text='PROXII HUB', font=('Segoe UI', 18, 'bold'), foreground='#60a5fa')
        title.pack(side='left')

        ttk.Button(header, text='Log Out', style='Danger.TButton', command=self.logout).pack(side='right')
        ttk.Button(header, text='Refresh', command=self.load_websites).pack(side='right', padx=(0, 8))
        ttk.Button(header, text='＋ Add Website', style='Primary.TButton', command=self.add_website).pack(side='right', padx=(0, 8))

        summary = ttk.Frame(self, padding=(24, 0, 24, 14))
        summary.pack(fill='x')

        self.pending_total_label = ttk.Label(summary, text='0', font=('Segoe UI', 20, 'bold'), foreground='#fbbf24', background='#020617')
        self.live_total_label = ttk.Label(summary, text='0', font=('Segoe UI', 20, 'bold'), foreground='#86efac', background='#020617')
        self.user_total_label = ttk.Label(summary, text='0', font=('Segoe UI', 20, 'bold'), foreground='#60a5fa', background='#020617')

        pending_card = ttk.Frame(summary, style='Card.TFrame', padding=(16, 12))
        pending_card.pack(side='left', fill='x', expand=True, padx=(0, 8))
        ttk.Label(pending_card, text='Pending Submissions', foreground='#94a3b8', background='#0f172a').pack(anchor='w')
        self.pending_total_label = ttk.Label(pending_card, text='0', font=('Segoe UI', 20, 'bold'), foreground='#fbbf24', background='#0f172a')
        self.pending_total_label.pack(anchor='w')

        live_card = ttk.Frame(summary, style='Card.TFrame', padding=(16, 12))
        live_card.pack(side='left', fill='x', expand=True, padx=8)
        ttk.Label(live_card, text='Live Websites', foreground='#94a3b8', background='#0f172a').pack(anchor='w')
        self.live_total_label = ttk.Label(live_card, text='0', font=('Segoe UI', 20, 'bold'), foreground='#86efac', background='#0f172a')
        self.live_total_label.pack(anchor='w')

        user_card = ttk.Frame(summary, style='Card.TFrame', padding=(16, 12))
        user_card.pack(side='left', fill='x', expand=True, padx=(8, 0))
        ttk.Label(user_card, text='Total Users', foreground='#94a3b8', background='#0f172a').pack(anchor='w')
        self.user_total_label = ttk.Label(user_card, text='0', font=('Segoe UI', 20, 'bold'), foreground='#60a5fa', background='#0f172a')
        self.user_total_label.pack(anchor='w')

        notebook = ttk.Notebook(self)
        notebook.pack(fill='both', expand=True, padx=24, pady=(0, 24))

        self.pending_frame = ttk.Frame(notebook, padding=12)
        self.live_frame = ttk.Frame(notebook, padding=12)
        notebook.add(self.pending_frame, text='Pending Submissions')
        notebook.add(self.live_frame, text='Live Websites')

        self.pending_tree = self.create_tree(self.pending_frame, ('Name', 'Submitted By', 'Category', 'URL'))
        pending_actions = ttk.Frame(self.pending_frame)
        pending_actions.pack(fill='x', pady=(10, 0))
        ttk.Button(pending_actions, text='✓ Approve', style='Success.TButton', command=self.approve_selected).pack(side='left')
        ttk.Button(pending_actions, text='✕ Reject / Delete', style='Danger.TButton', command=lambda: self.delete_selected(self.pending_tree)).pack(side='left', padx=8)

        self.live_tree = self.create_tree(self.live_frame, ('Name', 'Category', 'URL', 'Submitted By'))
        live_actions = ttk.Frame(self.live_frame)
        live_actions.pack(fill='x', pady=(10, 0))
        ttk.Button(live_actions, text='✎ Edit Website', style='Primary.TButton', command=lambda: self.edit_selected()).pack(side='left')
        ttk.Button(live_actions, text='✕ Delete Website', style='Danger.TButton', command=lambda: self.delete_selected(self.live_tree)).pack(side='left', padx=8)

        self.status_label = ttk.Label(self, text='')
        self.status_label.place(relx=.5, rely=.98, anchor='s')
        self.load_websites()

    def create_tree(self, parent, columns):
        frame = ttk.Frame(parent)
        frame.pack(fill='both', expand=True)

        tree = ttk.Treeview(frame, columns=columns, show='headings', selectmode='browse')
        for column in columns:
            tree.heading(column, text=column)
            tree.column(column, width=220 if column in ('Name', 'Submitted By') else 180, anchor='w')

        scrollbar = ttk.Scrollbar(frame, orient='vertical', command=tree.yview)
        tree.configure(yscrollcommand=scrollbar.set)
        tree.pack(side='left', fill='both', expand=True)
        scrollbar.pack(side='right', fill='y')
        tree.bind('<Double-1>', lambda _event: self.edit_selected() if tree is self.live_tree else None)
        return tree

    def set_status(self, text: str, is_error=False):
        if hasattr(self, 'status_label'):
            self.status_label.configure(text=text, foreground='#f87171' if is_error else '#86efac')

    def load_websites(self):
        try:
            self.set_status('Loading...')
            self.websites = self.service.list_websites()

            for tree in (self.pending_tree, self.live_tree):
                for item in tree.get_children():
                    tree.delete(item)

            pending_count = 0
            live_count = 0
            for website in self.websites:
                if website.get('is_approved'):
                    live_count += 1
                    self.live_tree.insert('', 'end', iid=website['id'], values=(
                        website.get('name', ''),
                        website.get('category', ''),
                        website.get('url', ''),
                        website.get('submitted_by') or '—',
                    ))
                else:
                    pending_count += 1
                    self.pending_tree.insert('', 'end', iid=website['id'], values=(
                        website.get('name', ''),
                        website.get('submitted_by') or 'Unknown',
                        website.get('category', ''),
                        website.get('url', ''),
                    ))

            user_count = self.service.count_users()
            self.pending_total_label.configure(text=str(pending_count))
            self.live_total_label.configure(text=str(live_count))
            self.user_total_label.configure(text=str(user_count))

            self.set_status(f'{pending_count} pending · {live_count} live')
        except Exception as exc:
            self.set_status(str(exc), True)

    def get_selected_website(self, tree):
        selection = tree.selection()
        if not selection:
            messagebox.showwarning('Selection', 'Select a website first.')
            return None
        website_id = selection[0]
        return next((item for item in self.websites if item['id'] == website_id), None)

    def add_website(self):
        dialog = WebsiteDialog(self, 'Add Website')
        self.wait_window(dialog)
        if not dialog.result:
            return

        try:
            logo_url = None
            if dialog.result['logo_path']:
                logo_url = self.service.upload_logo(dialog.result['logo_path'])

            payload = {
                'name': dialog.result['name'],
                'url': dialog.result['url'],
                'description': dialog.result['description'],
                'category': dialog.result['category'],
                'logo_url': logo_url,
                'is_approved': True,
                'submitted_by': None,
            }
            self.service.add_website(payload)
            self.set_status('Website added successfully.')
            self.load_websites()
        except Exception as exc:
            messagebox.showerror('Add Failed', str(exc), parent=self)

    def edit_selected(self):
        website = self.get_selected_website(self.live_tree)
        if not website:
            return

        dialog = WebsiteDialog(self, 'Edit Website', website)
        self.wait_window(dialog)
        if not dialog.result:
            return

        try:
            logo_url = website.get('logo_url')
            if dialog.result['logo_path']:
                logo_url = self.service.upload_logo(dialog.result['logo_path'])

            changes = {
                'name': dialog.result['name'],
                'url': dialog.result['url'],
                'description': dialog.result['description'],
                'category': dialog.result['category'],
                'logo_url': logo_url,
            }
            self.service.update_website(website['id'], changes)
            self.set_status('Website updated successfully.')
            self.load_websites()
        except Exception as exc:
            messagebox.showerror('Update Failed', str(exc), parent=self)

    def approve_selected(self):
        website = self.get_selected_website(self.pending_tree)
        if not website:
            return
        try:
            self.service.approve_website(website['id'])
            self.set_status('Website approved and added to the live Hub.')
            self.load_websites()
        except Exception as exc:
            messagebox.showerror('Approval Failed', str(exc), parent=self)

    def delete_selected(self, tree):
        website = self.get_selected_website(tree)
        if not website:
            return
        if not messagebox.askyesno('Confirm Delete', f"Delete '{website['name']}' permanently?", parent=self):
            return

        try:
            self.service.delete_website(website['id'])
            self.service.delete_logo(website.get('logo_url'))
            self.set_status('Website deleted successfully.')
            self.load_websites()
        except Exception as exc:
            messagebox.showerror('Delete Failed', str(exc), parent=self)

    def logout(self):
        try:
            self.service.sign_out()
        except Exception:
            pass
        self.show_login()

    def load_brand_assets(self):
        logo_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'public', 'favicon.png')
        if not os.path.isfile(logo_path):
            return
        image = Image.open(logo_path).convert('RGBA')
        self.brand_logo = ImageTk.PhotoImage(image.resize((72, 72), Image.Resampling.LANCZOS))
        self.iconphoto(True, self.brand_logo)
        icon_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'public', 'favicon.ico')
        if os.path.isfile(icon_path):
            self.iconbitmap(icon_path)
        self.brand_logo_small = ImageTk.PhotoImage(image.resize((42, 42), Image.Resampling.LANCZOS))

if __name__ == '__main__':
    app = ProxiiAdminApp()
    app.mainloop()
