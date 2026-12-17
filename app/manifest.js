export default function manifest(){
 return {
  id:'/',
  name:'Imyitwarire | School Conduct Portal',
  short_name:'Imyitwarire',
  description:'School conduct, student support and academic progress.',
  start_url:'/',
  scope:'/',
  display:'standalone',
  display_override:['standalone','minimal-ui'],
  orientation:'any',
  background_color:'#f8f4e5',
  theme_color:'#f8f4e5',
  categories:['education'],
  icons:[
   {src:'/icons/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
   {src:'/icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
   {src:'/icons/icon-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}
  ]
 }
}
