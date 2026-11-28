'use client'

import { Droplet } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type OpacityTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function OpacityToken({ icon: Icon = Droplet, ...props }: OpacityTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { OpacityToken, type OpacityTokenProps }
