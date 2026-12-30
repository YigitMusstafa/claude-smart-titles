![Dosya dolabı çekmecesinde üç etiket bandı: Empty cart 500 at checkout, + Stripe retries, + Invoice PDF](assets/hero.svg)

# Claude Code için akıllı sohbet adları

Claude Code sohbetlerine içindeki işe göre ad veren eklenti. Haftalar sonra `/resume` listesinde aradığını bulursun. Sohbet başka bir işe geçince yeni konu adın yanına eklenir.

[English](README.md)

## Neden

Claude Code sohbetin adını küçük bir modele ilk mesajını özetleterek koyuyor. O anda işin ne olduğu daha belli değil. Bu yüzden adlar belirsiz kalıyor, yazım ve sesle yazdırma hataları da listeye geçiyor.

Bu eklenti adı işi yapan modele yazdırır, hem de işi anladıktan sonra.

| Sen yazarsın | Sohbetin adı |
|---|---|
| "bi baksana ödeme yine bozuldu" | Boş sepette ödeme 500 hatası |
| "şimdi de stripe aynı webhook'u iki kere atıyor" | Boş sepette ödeme 500 hatası + Stripe tekrarları |
| "bi de fatura pdf'inde son satır kesiliyor" | Boş sepette ödeme 500 hatası + Stripe tekrarları + Fatura PDF'i |

## Kurulum

Claude Code içinde:

```
/plugin marketplace add YigitMusstafa/claude-smart-titles
/plugin install smart-titles@yigitmusstafa
```

`PATH` üzerinde [Node.js](https://nodejs.org) 18 ya da üstü gerekir. Başka kurulum ya da ayar yok.

## Ne yapar

- **Sohbete ad koyar.** İş anlaşılınca, senin yazdığın dilde.
- **Her 4 mesajda bir konuya bakar.** Ayrı bir iş `+` ile eklenir. Aynı işin düzeltmesi, testi ve commit'i eklenmez.
- **Adı okunur tutar.** 110 harfi geçerse Claude konuları kısaltıp adı yeniden yazar.
- **Senin koyduğun ada dokunmaz.** `/rename` ile verdiğin ad, sen istemedikçe değişmez.
- **Betiklere karışmaz.** `claude -p` ile koşan işlere dokunmaz.

Doğrudan da isteyebilirsin: "bu sohbetin adını şu yap", "ada PDF düzeltmesini de ekle", "eski sohbetleri adlandır". Eski sohbetlerde Claude önce yeni adların listesini gösterir, sonra değiştirir.

## Ayar

Konu kontrolü 4 mesajda birdir. Değiştirmek için `~/.claude/settings.json` dosyasına ekle:

```json
{
  "env": { "SMART_TITLES_EVERY": "8" }
}
```

`0` kontrolü kapatır; sohbet ilk adını yine alır.

## Nasıl çalışır

İki hook, bağımlılığı olmayan tek bir küçük betiği çalıştırır.

1. `SessionStart`, Claude'a iyi bir adın kurallarını ve adı koyan komutu verir.
2. Claude işi anlayınca komutu çalıştırır. Ad, `/rename` ile aynı biçimde sohbetin kaydına yazılır.
3. `UserPromptSubmit`, yeni adı açık pencerede gösterir ve her 4. mesajda konuyu sordurur.

Betik internete çıkmaz. Her sohbet için `~/.claude/smart-titles` içinde küçük bir dosya tutar, 60 gün sonra siler. Kurallar her sohbete birkaç yüz token, her konu kontrolü yüz token'dan biraz fazlasını ekler.

## Bilmekte fayda var

- Yeni ad, açık pencerede bir sonraki mesajından sonra görünür.
- Eklentiyi kurduğunda zaten açık olan sohbetlerde adın gelmesi 4 mesajı bulabilir.
- Adı bir model yazıyor, arada tutturamadığı olur. İstediğini söyle, değiştirir.

## Kaldırma

```
/plugin uninstall smart-titles@yigitmusstafa
```

Konmuş adlar kalır. `~/.claude/smart-titles` klasörünü silebilirsin.

[MIT](LICENSE). Bağımsız bir projedir, Anthropic ile bağlantısı yoktur.
