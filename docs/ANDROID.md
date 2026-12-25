# Link e app Android

O jogo é publicado sozinho a cada mudança na `main`: o site vai para a Cloudflare e o app fica em `/evolve.apk`, no mesmo endereço. Para isso, o GitHub precisa de seis segredos. Isso é feito uma vez só.

## Testar no celular, sem configurar nada

1. No GitHub, abra **Actions → APK** e a execução mais recente.
2. Em **Artifacts**, baixe `evolve-teste` e extraia o `.zip`.
3. Passe o `evolve-teste.apk` para o celular e abra. O Android pede para permitir a instalação de fontes desconhecidas.

Ele aparece como "Evolve teste", separado do jogo de verdade. Um APK de teste instala por cima do outro e mantém o progresso, porque todos usam a mesma chave, `android/app/teste.keystore`. A exceção são os APKs anteriores à etapa 3: desinstale o antigo uma última vez. Ela é pública e só serve para o teste: instale esses APKs apenas se vierem daqui.

## Criar a chave do app

A chave prova que uma atualização veio de você. **Se ela se perder, ninguém consegue atualizar o app sem desinstalar e perder o progresso.** Precisa do Java instalado no computador.

```sh
keytool -genkeypair -v -keystore evolve.jks -alias evolve -keyalg RSA -keysize 4096 -validity 10000
```

Ele pede uma senha e alguns dados, que podem ficar em branco. O nome digitado aqui fica visível dentro do APK. Guarde o `evolve.jks` e a senha em dois lugares seguros, fora do repositório.

Depois, transforme o arquivo em texto:

```sh
base64 -w0 evolve.jks > chave.txt          # Linux
base64 -i evolve.jks -o chave.txt          # Mac
```

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\evolve.jks")) | Set-Content chave.txt  # Windows
```

## Criar o acesso da Cloudflare

1. Crie uma conta gratuita em <https://dash.cloudflare.com>.
2. Em **Workers & Pages**, copie o **Account ID**. Na primeira vez, escolha também o seu endereço `workers.dev`.
3. Em **My Profile → API Tokens**, crie um token com o modelo **Edit Cloudflare Workers**, só para a sua conta. Para a cópia na nuvem, acrescente a permissão **Account → D1 → Edit**.

## Cadastrar os segredos

No repositório: **Settings → Secrets and variables → Actions → New repository secret**.

| Segredo | Valor |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | o conteúdo de `chave.txt` |
| `ANDROID_KEYSTORE_PASSWORD` | a senha da chave |
| `ANDROID_KEY_ALIAS` | `evolve` |
| `ANDROID_KEY_PASSWORD` | a mesma senha |
| `CLOUDFLARE_API_TOKEN` | o token |
| `CLOUDFLARE_ACCOUNT_ID` | o Account ID |

Apague o `chave.txt`. Nunca mande esses valores por mensagem nem os coloque no repositório.

O link do jogo aparece no fim da execução **Site**, em **Actions**. Sem os segredos da Cloudflare, nada é publicado. Sem a chave, o site sai sem o botão do app.

## Ligar a cópia na nuvem (opcional)

Sem isto o jogo funciona igual, só que cada aparelho guarda o seu progresso.

1. Publique uma vez e copie o endereço do jogo, como `https://evolve.seu-nome.workers.dev`.
2. No repositório: **Settings → Secrets and variables → Actions → Variables → New repository variable**. Nome `EVOLVE_URL`, valor o endereço, sem barra no fim.
3. Rode **Site** de novo, em **Actions**. O banco é criado sozinho, e aparece **Opções → Cópia na nuvem** no site e no app.

O servidor guarda só um resumo do código (hash), nunca o código. Cada código vê apenas os próprios jogos.
