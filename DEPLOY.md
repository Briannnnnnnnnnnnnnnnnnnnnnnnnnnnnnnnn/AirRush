# 🚀 Como Compartilhar o Sky Diver

## ⭐ Opção 1: Vercel (Recomendado - Grátis)

A maneira mais fácil e rápida de compartilhar o jogo online:

### Passo a Passo:

1. **Crie uma conta grátis na Vercel:**
   - Acesse: https://vercel.com/signup
   - Faça login com GitHub, GitLab ou email

2. **Conecte este projeto:**
   - Suba o código para um repositório Git (GitHub/GitLab)
   - Na Vercel, clique em "Add New Project"
   - Importe o repositório
   - Configure:
     - **Framework Preset:** Vite
     - **Build Command:** `npm run build`
     - **Output Directory:** `dist`
   - Clique em "Deploy"

3. **Compartilhe o link:**
   - Vercel vai gerar um link tipo: `https://sky-diver-xxxxx.vercel.app`
   - Pronto! Qualquer pessoa pode acessar e jogar

**Vantagens:**
✅ 100% grátis
✅ HTTPS automático
✅ Deploy em segundos
✅ Atualização automática a cada commit
✅ CDN global (jogo rápido em qualquer lugar)

---

## 🌐 Opção 2: Netlify (Também Grátis)

Alternativa similar à Vercel:

### Passo a Passo:

1. **Crie uma conta:** https://app.netlify.com/signup
2. **Arraste a pasta `dist/`** direto no site
3. **Pronto!** Link gerado instantaneamente

Ou via Git:
1. Conecte o repositório
2. Configure:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
3. Deploy automático

---

## 🐙 Opção 3: GitHub Pages (Grátis)

Deploy direto do GitHub:

### Configuração:

1. **Adicione ao `package.json`:**
```json
{
  "scripts": {
    "deploy": "npm run build && npx gh-pages -d dist"
  }
}
```

2. **Instale a dependência:**
```bash
npm install --save-dev gh-pages
```

3. **Configure o `vite.config.js`:**
```javascript
export default defineConfig({
  base: '/nome-do-repositorio/', // Troque pelo nome do seu repo
  // ... resto da config
})
```

4. **Deploy:**
```bash
npm run deploy
```

5. **Ative no GitHub:**
   - Settings → Pages → Source: `gh-pages` branch
   - Link: `https://seu-usuario.github.io/nome-do-repositorio/`

---

## 📱 Opção 4: Compartilhar Local (Testes Rápidos)

Para testar no celular sem deploy:

### Via ngrok (expõe localhost publicamente):

1. **Instale ngrok:** https://ngrok.com/download
2. **Rode o servidor local:**
```bash
npm run serve
```
3. **Exponha publicamente:**
```bash
ngrok http 4173
```
4. **Compartilhe o link:** Válido por 2 horas (plano grátis)

### Via rede local (mesma WiFi):

1. **Rode o servidor:**
```bash
npm run serve
```
2. **Descubra seu IP local:**
```bash
# Linux/Mac:
hostname -I | awk '{print $1}'

# Windows:
ipconfig
```
3. **Acesse no celular:** `http://SEU_IP:4173`

---

## 🎯 Checklist de Deploy

Antes de compartilhar, certifique-se:

- [ ] Build passa sem erros: `npm run build` ✅
- [ ] Jogo funciona localmente: `npm run serve`
- [ ] Meta tags atualizadas (`index.html`)
- [ ] Favicon/ícones configurados
- [ ] Testado no mobile (touch funciona)

---

## 🔗 Links Úteis

- **Vercel Docs:** https://vercel.com/docs
- **Netlify Docs:** https://docs.netlify.com
- **GitHub Pages:** https://pages.github.com
- **Vite Deploy Guide:** https://vitejs.dev/guide/static-deploy

---

## 💡 Dica Final

**Para máximo alcance:**
1. Use Vercel/Netlify (melhor performance global)
2. Compartilhe o link nas redes sociais
3. Adicione ao perfil do GitHub como projeto destacado
4. Crie um QR Code do link para facilitar acesso mobile

**QR Code Generator:** https://www.qr-code-generator.com/
