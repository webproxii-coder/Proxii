import os
import runpy

project_root = os.path.dirname(__file__)
main_file = os.path.join(project_root, 'desktop_app', 'main.py')
runpy.run_path(main_file, run_name='__main__')
