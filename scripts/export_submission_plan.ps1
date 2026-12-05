param(
    [string]$DocumentPath = (Join-Path $PSScriptRoot '..\原据｜知乎黑客松产品说明计划书（重写版）.docx')
)
$ErrorActionPreference = 'Stop'
$resolvedDocument = (Resolve-Path -LiteralPath $DocumentPath).Path
$pdfOutput = [System.IO.Path]::ChangeExtension($resolvedDocument, '.pdf')
$proposalWord = $null
$proposalDocument = $null
try {
    # Native document object model export; no changes to the user's open documents.
    $proposalWord = New-Object -ComObject Word.Application
    $proposalWord.Visible = $false
    $proposalWord.DisplayAlerts = 0
    $proposalDocument = $proposalWord.Documents.Open($resolvedDocument, $false, $true)
    $proposalDocument.Repaginate()
    $proposalDocument.ExportAsFixedFormat($pdfOutput, 17)
    Write-Output $pdfOutput
} finally {
    if ($proposalDocument) {
        $proposalDocument.Close(0)
        [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($proposalDocument)
    }
    if ($proposalWord) {
        $proposalWord.Quit()
        [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($proposalWord)
    }
}
