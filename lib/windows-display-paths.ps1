$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
public static class LiturgiaDisplayPaths {
[DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags,out uint paths,out uint modes);
[DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags,ref uint paths,IntPtr pathArray,ref uint modes,IntPtr modeArray,IntPtr topology);
[DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(IntPtr request);
static string Text(IntPtr p,int offset,int max){return Marshal.PtrToStringUni(IntPtr.Add(p,offset),max).Split('\0')[0];}
static IntPtr Info(int type,int size,IntPtr adapter,int id){IntPtr b=Marshal.AllocHGlobal(size);for(int i=0;i<size;i++)Marshal.WriteByte(b,i,0);Marshal.WriteInt32(b,0,type);Marshal.WriteInt32(b,4,size);Marshal.WriteInt64(b,8,Marshal.ReadInt64(adapter));Marshal.WriteInt32(b,16,id);if(DisplayConfigGetDeviceInfo(b)!=0){Marshal.FreeHGlobal(b);return IntPtr.Zero;}return b;}
public class Row {public int x,y,width,height,technology,connector,targetId;public string adapter,monitor,name;}
public static Row[] Get(){
 for(int attempt=0;attempt<3;attempt++){
 uint n,m;int rc=GetDisplayConfigBufferSizes(2,out n,out m);if(rc!=0)throw new Exception("Display buffer "+rc);
 IntPtr p=Marshal.AllocHGlobal(checked((int)n*72)),q=Marshal.AllocHGlobal(checked((int)m*64));
 try{rc=QueryDisplayConfig(2,ref n,p,ref m,q,IntPtr.Zero);if(rc==122)continue;if(rc!=0)throw new Exception("Display query "+rc);
 var result=new List<Row>();for(int i=0;i<n;i++){
 IntPtr a=IntPtr.Add(p,i*72);int mi=Marshal.ReadInt32(a,12);if(mi<0||mi>=m||Marshal.ReadInt32(a,60)==0)continue;
 IntPtr mode=IntPtr.Add(q,mi*64);if(Marshal.ReadInt32(mode,0)!=1)continue;
 IntPtr t=Info(2,420,IntPtr.Add(a,20),Marshal.ReadInt32(a,28)),g=Info(4,276,IntPtr.Add(a,20),0);
 try{if(t==IntPtr.Zero||g==IntPtr.Zero)continue;
 result.Add(new Row{x=Marshal.ReadInt32(mode,28),y=Marshal.ReadInt32(mode,32),width=Marshal.ReadInt32(mode,16),height=Marshal.ReadInt32(mode,20),technology=Marshal.ReadInt32(t,24),connector=Marshal.ReadInt32(t,32),targetId=Marshal.ReadInt32(a,28),adapter=Text(g,20,128),name=Text(t,36,64),monitor=Text(t,164,128)});
 }finally{if(t!=IntPtr.Zero)Marshal.FreeHGlobal(t);if(g!=IntPtr.Zero)Marshal.FreeHGlobal(g);}
 }return result.ToArray();
 }finally{Marshal.FreeHGlobal(p);Marshal.FreeHGlobal(q);}
 }throw new Exception("Display topology changed repeatedly");
}
}
'@
$rows=@([LiturgiaDisplayPaths]::Get())
ConvertTo-Json -InputObject $rows -Compress -Depth 4
