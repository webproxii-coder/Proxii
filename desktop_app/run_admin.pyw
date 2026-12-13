import os
import runpy

main_file = os.path.join(os.path.dirname(__file__), 'main.py')
runpy.run_path(main_file, run_name='__main__')
