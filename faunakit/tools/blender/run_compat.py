# run a newer-Blender script on Blender 2.93: drop glTF export options 2.93 doesn't know
import sys
script = sys.argv[sys.argv.index('--') + 1]
sys.argv = [sys.argv[0], '--'] + sys.argv[sys.argv.index('--') + 2:]
src = open(script).read().replace(", export_image_format='WEBP', export_image_quality=88", "")
exec(compile(src, script, 'exec'), {'__name__': '__main__'})
