# jkapsalis.github.io

Personal site of Ioannis Kapsalis: main screen, about, experience, and step-by-step infrastructure lab guides.

Live at <https://jkapsalis.github.io/>

## Structure

```
index.html                  Main screen: photo and links on the left; BJJ videos and a terminal you can type in on the right
about/                      About me: skills, education, contact
experience/                 Work experience
projects/                   All labs with their steps
projects/saltstack/         SaltStack master & minions
projects/elk-stack/         ELK Stack + Filebeat on Docker
projects/vault-pki/         Vault PKI Interface Manager (+ the script)
projects/pacemaker/         Pacemaker HA web cluster
projects/tsql/              T-SQL attribute updates
assets/                     Shared CSS, fonts, the photo, the tool logos and the BJJ dot videos
```

Plain HTML and CSS, plus one small script for the terminal (`assets/terminal.js`) and a few lines on the experience page that count the months of the current job. No build step. Preview locally:

```bash
python3 -m http.server 8000
```

Tool logos come from [Devicon](https://devicon.dev) (MIT), [Simple Icons](https://simpleicons.org) (CC0) and [ClusterLabs](https://clusterlabs.org). They are trademarks of their owners.
