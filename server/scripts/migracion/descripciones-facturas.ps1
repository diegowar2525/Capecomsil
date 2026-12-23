# Lectura directa de los libros locales. No se modifican ni se ejecutan macros.
param([switch]$Aplicar, [string]$Enero = (Join-Path $HOME 'Downloads/ENERO -2026-new.xlsm'))
$ErrorActionPreference='Stop'
$root=Join-Path $PSScriptRoot '../../../.local-migracion/2026'
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-ExcelXml($name){$s=[IO.StreamReader]::new($z.GetEntry("xl/$name.xml").Open());try{[xml]$s.ReadToEnd()}finally{$s.Dispose()}}
function Read-Book($path){$script:z=[IO.Compression.ZipFile]::OpenRead((Resolve-Path $path).Path)
$script:a=@((Read-ExcelXml sharedStrings).sst.si | ForEach-Object {if ($_.t) {$_.t.InnerText ?? $_.t} else {$_.InnerText}})}
function Get-ExcelRows($i){foreach($r in (Read-ExcelXml "worksheets/sheet$i").worksheet.sheetData.row){$line=@{fila=[int]$r.r};foreach($c in $r.c){$k=$c.r -replace '\d','';if($c.t -eq 's'){$line[$k]=$a[[int]$c.v]}elseif($c.v){$line[$k]=$c.v}};if($line.Count -gt 1){[pscustomobject]$line}}}

# Selección revisada por número de factura y cheque. No inferir el destino por longitud del texto.
$criterios=@{
    '14404'  = @('815','registro')
    '5230'   = @('817','lubricacion')
    '607'    = @('823','registro')
    '52777464' = @('825','iess')
    '183032' = @('826','registro')
    '181057' = @('827','registro')
    '183569' = @('828','ambas')
    '180934' = @('833','registro')
    '181827' = @('835','registro')
    '181218' = @('836','registro')
    '5616'   = @('841','ambas')
}
$libro=Get-Item -LiteralPath $Enero
if($libro.Name -ne 'ENERO -2026-new.xlsm'){throw 'Se requiere el libro autorizado de enero'}
$rows=foreach($mes in '04','06','07','09'){
    $files=@(Get-ChildItem "$root/$mes/fuentes/*.xlsm" | Where-Object Name -notlike 'ENERO*')
    if($mes -eq '04'){$files+=$libro}
    foreach($file in $files){
        Read-Book $file.FullName
        try {
            $sheets=(Read-ExcelXml workbook).workbook.sheets.sheet
            if($file.FullName -eq $libro.FullName){
                $registroHoja=$sheets | Where-Object name -eq 'REGISTRO CHEQUES'
                $registros=Get-ExcelRows ([int]($registroHoja.id -replace 'rId',''))
            }
            foreach($sheet in $sheets){
                $cheques=$sheet.name -eq 'CHEQUES' -and $file.Name -eq 'ENERO -2026-new.xlsm'
                if(!$cheques -and $sheet.name -ne 'GASTO MECHITA'){continue}
                $index=[int]($sheet.id -replace 'rId','')
                $datos=Get-ExcelRows $index
                foreach($row in $datos){
                    $desc=if($cheques){$row.F}else{$row.H}
                    $amount=if($cheques){$row.A ?? $row.E}else{$row.G}
                    $ref=if($cheques){$row.D}else{$row.B}
                    # CHEQUES!29 repite el número de otra factura. El cheque 834 la identifica en el registro.
                    if($cheques -and $row.fila -eq 29 -and $row.N -eq '834'){
                        $registro=$registros | Where-Object { $_.fila -eq 30 -and $_.H -eq '834' -and $_.G -eq $amount }
                        if($registro.M -eq 'FACT#181826'){$ref=$registro.M; $desc=$registro.L}
                    }
                    # La diferencia de abril está rotulada junto al total en I115.
                    if($file.Name -eq 'ABRIL-2026.xlsm' -and $row.fila -eq 112 -and $row.H -eq '-274.5'){
                        $total=$datos | Where-Object { $_.fila -eq 115 -and $_.H -eq $row.H }
                        if($total.I -eq 'IEES AREVALO'){$desc=$total.I; $amount='274.50'}
                    }
                    if($desc -and $amount -match '^\d+(\.\d+)?$'){
                        $fuente=@{archivo=$file.Name;hoja=$sheet.name;fila=$row.fila;texto=$desc;importe=$amount;referencia=$ref}
                        if($cheques -and $row.C -eq 'SRI' -and $row.AL -eq '959' -and $row.AM -eq '873'){
                            $fuente.cheque=$row.AL
                            $fuente.proveedor=$row.C
                        }
                        $numero=$ref -replace '\D',''
                        if($cheques -and $criterios.ContainsKey($numero)){
                            $cheque,$modo=$criterios[$numero]
                            $mov=@($registros | Where-Object { $_.H -eq $cheque -and $_.G -eq $amount -and $_.L })
                            $columnas='J','N','R','V','Z','AD','AH','AL','AP','AT','AX','BB'
                            $coincide=$columnas | Where-Object { $row.$_ -eq $cheque }
                            if($coincide -and $mov.Count -eq 1 -and (($mov[0].M -replace '\D','') -eq $numero -or
                               ($modo -eq 'iess' -and $mov[0].C -eq 'IESS' -and $row.C -eq 'IESS'))){
                                $fuente.original=$desc
                                $fuente.cheque=$cheque
                                $fuente.registro=$mov[0].L
                                $fuente.filaRegistro=$mov[0].fila
                                $fuente.texto=switch($modo){
                                    'registro' {$mov[0].L}
                                    'ambas' {"$desc · $($mov[0].L)"}
                                    'iess' {"$($mov[0].L) · DIC-2025"}
                                    # Las filas 6 y 12 difieren en el período. Usar solo el concepto común.
                                    'lubricacion' {'SERVICIO DE LUBRICADORA'}
                                }
                            }
                        }
                        $fuente
                    }
                }
            }
        } finally {$z.Dispose()}
    }
}
$OutputEncoding=[Text.UTF8Encoding]::new($false)
Push-Location (Join-Path $PSScriptRoot '../..')
try {
    $evidencia=Join-Path $root 'conciliacion-descripciones.json'
    if($Aplicar){
        $rows | Where-Object cheque | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $evidencia -Encoding utf8
    }
    $rows | ConvertTo-Json -Compress | node scripts/migracion/descripciones-facturas.js $(if($Aplicar){'--aplicar'}else{'--simular'})
    if($LASTEXITCODE){throw 'Falló la conciliación de descripciones'}
} finally {Pop-Location}
