import sys

from pdfrw import PdfWriter
from pdfrw.objects.pdfname import PdfName
from pdfrw.objects.pdfstring import PdfString
from pdfrw.objects.pdfdict import PdfDict
from pdfrw.objects.pdfarray import PdfArray

def create_script(js):
  action = PdfDict()
  action.S = PdfName.JavaScript
  action.JS = "try {"+js+"} catch (e) {app.alert(e.stack || e)}"
  return action
  
def create_page(width, height):
  page = PdfDict()
  page.Type = PdfName.Page
  page.MediaBox = PdfArray([0, 0, width, height])

  page.Resources = PdfDict()
  page.Resources.Font = PdfDict()
  page.Resources.Font.F1 = PdfDict()
  page.Resources.Font.F1.Type = PdfName.Font
  page.Resources.Font.F1.Subtype = PdfName.Type1
  page.Resources.Font.F1.BaseFont = PdfName.Courier
  
  return page

def create_field(name, x, y, width, height, value="", f_type=PdfName.Tx):
  annotation = PdfDict()
  annotation.Type = PdfName.Annot
  annotation.Subtype = PdfName.Widget
  annotation.FT = f_type
  annotation.Ff = 2
  annotation.Rect = PdfArray([x, y, x + width, y + height])
  annotation.T = PdfString.encode(name)
  annotation.V = PdfString.encode(value)

  annotation.BS = PdfDict()
  annotation.BS.W = 0

  annotation.indirect = True
  return annotation

def create_text(x, y, size, txt):
  return f"""
  BT
  /F1 {size} Tf
  {x} {y} Td ({txt}) Tj
  ET
  """

def create_button(name, x, y, width, height, value):
  button = create_field(name, x, y, width, height, f_type=PdfName.Btn)
  button.AA = PdfDict()
  button.Ff = 65536
  button.MK = PdfDict()
  button.MK.BG = PdfArray([0.90])
  button.MK.CA = value
  return button

if __name__ == "__main__":
  with open(sys.argv[1]) as f:
    js = f.read()

  writer = PdfWriter()
  page = create_page(540, 420)
  page.AA = PdfDict(O=create_script(js))
  transcript = create_field("story", 20, 112, 500, 256, "Booting Linux...")
  transcript.Ff = 4097  # read-only, multiline
  prompt = create_field("prompt", 20, 76, 425, 22)
  prompt.MK = PdfDict(BG=PdfArray([0.94]))
  prompt.MaxLen = 80
  send = create_button("send", 455, 76, 65, 22, "Send")
  send.AA.U = create_script("send_prompt()")
  status = create_field("status", 20, 374, 500, 16, "Loading Stories260K...")
  status.Ff = 1
  page.Annots = PdfArray([transcript, prompt, send, status])
  page.Contents = PdfDict()
  page.Contents.stream = "\n".join([
    create_text(20, 394, 20, "PDFLLM"),
    create_text(20, 101, 9, "Your story starter"),
    create_text(20, 58, 9, "Project: https://github.com/nupam/pdfllm"),
    create_text(20, 44, 9, "Forked from: https://github.com/ading2210/linuxpdf"),
    create_text(20, 30, 9, "Runner: https://github.com/karpathy/llama2.c"),
    create_text(20, 16, 9, "Weights: https://huggingface.co/karpathy/tinyllamas"),
  ])
  writer.addpage(page)
  writer.trailer.Root.AcroForm = PdfDict(Fields=page.Annots,
      DA=PdfString.encode("/F1 11 Tf 0 g"), DR=page.Resources)
  writer.write(sys.argv[2])
